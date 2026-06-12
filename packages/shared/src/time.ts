/**
 * Wall-clock ↔ UTC conversion helpers using only `Intl.DateTimeFormat`.
 * Bookings are stored as UTC instants (timestamptz); opening hours are
 * salon-local wall-clock times, so availability math happens in local
 * minutes-from-midnight and converts at the edges. DST-safe.
 */

export const MINUTES_IN_DAY = 24 * 60;

/** "HH:mm" or "HH:mm:ss" → minutes from midnight. */
export function timeStringToMinutes(time: string): number {
  const [h = 0, m = 0] = time.split(':').map(Number);
  return h * 60 + m;
}

/** Minutes from midnight → "HH:mm". */
export function minutesToTimeString(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function getTimeZoneOffsetMs(date: Date, timeZone: string): number {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts: Record<string, number> = {};
  for (const { type, value } of dtf.formatToParts(date)) {
    if (type !== 'literal') parts[type] = Number(value);
  }
  const asUtc = Date.UTC(
    parts.year ?? 1970,
    (parts.month ?? 1) - 1,
    parts.day ?? 1,
    parts.hour === 24 ? 0 : (parts.hour ?? 0),
    parts.minute ?? 0,
    parts.second ?? 0,
  );
  return asUtc - date.getTime();
}

/**
 * Converts a local date ("YYYY-MM-DD") + minutes from midnight in `timeZone`
 * to a UTC ISO string. Handles DST by iterating the offset to a fixed point.
 */
export function localToUtcIso(dateStr: string, minutes: number, timeZone: string): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  const naiveUtc = Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1, 0, minutes);
  let offset = getTimeZoneOffsetMs(new Date(naiveUtc), timeZone);
  // Second pass: near DST transitions the first guess can be off by the shift.
  offset = getTimeZoneOffsetMs(new Date(naiveUtc - offset), timeZone);
  return new Date(naiveUtc - offset).toISOString();
}

/** Local "YYYY-MM-DD" of a UTC instant in `timeZone`. */
export function utcToLocalDateString(iso: string | Date, timeZone: string): string {
  const date = typeof iso === 'string' ? new Date(iso) : iso;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/** Minutes from local midnight of a UTC instant in `timeZone`. */
export function utcToLocalMinutes(iso: string | Date, timeZone: string): number {
  const date = typeof iso === 'string' ? new Date(iso) : iso;
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  let h = 0;
  let m = 0;
  for (const { type, value } of parts) {
    if (type === 'hour') h = Number(value) === 24 ? 0 : Number(value);
    if (type === 'minute') m = Number(value);
  }
  return h * 60 + m;
}

/** Local weekday (0=Sunday … 6=Saturday, JS convention) of a date string. */
export function localWeekday(dateStr: string): number {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1)).getUTCDay();
}
