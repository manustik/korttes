import { randomBytes } from 'node:crypto';
import {
  type Booking,
  bookings,
  getDb,
  openingHours,
  type Salon,
  type Service,
  type Stylist,
  salonClosures,
  serviceStylists,
  stylistHours,
  stylists,
  type TimeBlock,
  timeBlocks,
} from '@korttes/db';
import {
  BOOKING_LEAD_TIME_MINUTES,
  type BusyInterval,
  computeAvailableStartTimes,
  localToUtcIso,
  localWeekday,
  MINUTES_IN_DAY,
  minutesToTimeString,
  timeStringToMinutes,
  utcToLocalDateString,
  utcToLocalMinutes,
} from '@korttes/shared';
import { and, count, eq, gt, gte, inArray, lt, ne } from 'drizzle-orm';

export interface Slot {
  /** "HH:mm" local salon time. */
  time: string;
  stylistIds: string[];
}

function dayUtcRange(dateStr: string, timezone: string): { from: Date; to: Date } {
  return {
    from: new Date(localToUtcIso(dateStr, 0, timezone)),
    to: new Date(localToUtcIso(dateStr, MINUTES_IN_DAY, timezone)),
  };
}

async function loadDayContext(
  salon: Salon,
  dateStr: string,
  stylistId?: string,
  allowedStylistIds?: Set<string> | null,
  excludeBookingId?: string,
) {
  const db = getDb();
  const weekday = localWeekday(dateStr);

  const hoursRow = await db.query.openingHours.findFirst({
    where: and(eq(openingHours.salonId, salon.id), eq(openingHours.weekday, weekday)),
  });

  const allCandidates = await db.query.stylists.findMany({
    where: stylistId
      ? and(eq(stylists.salonId, salon.id), eq(stylists.id, stylistId))
      : and(eq(stylists.salonId, salon.id), eq(stylists.isActive, true)),
    orderBy: (s, { asc }) => [asc(s.sortOrder)],
  });
  // Restrict to the stylists that perform this service (null = all of them).
  const candidates = allowedStylistIds
    ? allCandidates.filter((s) => allowedStylistIds.has(s.id))
    : allCandidates;

  const { from, to } = dayUtcRange(dateStr, salon.timezone);
  const dayBookings = candidates.length
    ? await db.query.bookings.findMany({
        where: and(
          eq(bookings.salonId, salon.id),
          eq(bookings.status, 'confirmed'),
          excludeBookingId ? ne(bookings.id, excludeBookingId) : undefined,
          inArray(
            bookings.stylistId,
            candidates.map((s) => s.id),
          ),
          gte(bookings.startsAt, from),
          lt(bookings.startsAt, to),
        ),
      })
    : [];

  // Ad-hoc time blocks overlapping the day (salon-wide or per-stylist).
  const dayBlocks = await db.query.timeBlocks.findMany({
    where: and(
      eq(timeBlocks.salonId, salon.id),
      lt(timeBlocks.startsAt, to),
      gt(timeBlocks.endsAt, from),
    ),
  });

  return { hoursRow, candidates, dayBookings, dayBlocks };
}

/** True when the salon has marked this date as closed (holiday). */
async function isClosedDate(salonId: string, dateStr: string): Promise<boolean> {
  const db = getDb();
  const [row] = await db
    .select({ id: salonClosures.id })
    .from(salonClosures)
    .where(and(eq(salonClosures.salonId, salonId), eq(salonClosures.date, dateStr)))
    .limit(1);
  return Boolean(row);
}

interface DayHours {
  opensAt: string;
  closesAt: string;
  breakStartsAt: string | null;
  breakEndsAt: string | null;
}

/**
 * Per-stylist hours for a weekday. `custom` = stylists with their own schedule
 * (those NOT in it follow the salon); `byStylist` = the hours of those who work
 * this weekday (a custom stylist missing here is off that day).
 */
async function loadStylistHours(stylistIds: string[], weekday: number) {
  const db = getDb();
  const empty = { custom: new Set<string>(), byStylist: new Map<string, DayHours>() };
  if (!stylistIds.length) return empty;
  const rows = await db
    .select({
      stylistId: stylistHours.stylistId,
      weekday: stylistHours.weekday,
      opensAt: stylistHours.opensAt,
      closesAt: stylistHours.closesAt,
      breakStartsAt: stylistHours.breakStartsAt,
      breakEndsAt: stylistHours.breakEndsAt,
    })
    .from(stylistHours)
    .where(inArray(stylistHours.stylistId, stylistIds));
  const custom = new Set(rows.map((r) => r.stylistId));
  const byStylist = new Map<string, DayHours>();
  for (const r of rows) {
    if (r.weekday === weekday) {
      byStylist.set(r.stylistId, {
        opensAt: r.opensAt,
        closesAt: r.closesAt,
        breakStartsAt: r.breakStartsAt,
        breakEndsAt: r.breakEndsAt,
      });
    }
  }
  return { custom, byStylist };
}

/** The stylists assigned to a service; null when none are (= every stylist does it). */
async function serviceStylistSet(serviceId: string): Promise<Set<string> | null> {
  const db = getDb();
  const rows = await db
    .select({ stylistId: serviceStylists.stylistId })
    .from(serviceStylists)
    .where(eq(serviceStylists.serviceId, serviceId));
  return rows.length ? new Set(rows.map((r) => r.stylistId)) : null;
}

function busyFor(stylistId: string, dayBookings: Booking[], timezone: string): BusyInterval[] {
  return dayBookings
    .filter((b) => b.stylistId === stylistId)
    .map((b) => ({
      startMin: utcToLocalMinutes(b.startsAt, timezone),
      endMin: utcToLocalMinutes(b.endsAt, timezone),
    }));
}

/** Time blocks affecting a stylist: their own + salon-wide (stylistId null). */
function blocksFor(stylistId: string, dayBlocks: TimeBlock[], timezone: string): BusyInterval[] {
  return dayBlocks
    .filter((b) => b.stylistId === stylistId || b.stylistId === null)
    .map((b) => ({
      startMin: utcToLocalMinutes(b.startsAt, timezone),
      endMin: utcToLocalMinutes(b.endsAt, timezone),
    }));
}

function minStartForToday(salon: Salon, dateStr: string): number | undefined {
  const now = new Date();
  if (utcToLocalDateString(now, salon.timezone) !== dateStr) return undefined;
  return utcToLocalMinutes(now, salon.timezone) + BOOKING_LEAD_TIME_MINUTES;
}

function isWithinStylistAdvanceWindow(
  stylist: Stylist,
  dateStr: string,
  timezone: string,
): boolean {
  if (stylist.bookingAdvanceDays == null) return true;
  const today = utcToLocalDateString(new Date(), timezone);
  const dayMs = 24 * 60 * 60 * 1000;
  const daysAhead = Math.round(
    (Date.parse(`${dateStr}T00:00:00.000Z`) - Date.parse(`${today}T00:00:00.000Z`)) / dayMs,
  );
  return daysAhead <= stylist.bookingAdvanceDays;
}

/**
 * Computes the bookable slots for a salon/service/date. With `stylistId` the
 * result covers only that stylist; otherwise it is the per-time union of all
 * active stylists, so the booking step can resolve "any stylist".
 */
export async function getDayAvailability(
  salon: Salon,
  service: Service,
  dateStr: string,
  stylistId?: string,
  options?: { excludeBookingId?: string },
): Promise<Slot[]> {
  if (await isClosedDate(salon.id, dateStr)) return [];
  const allowed = await serviceStylistSet(service.id);
  const { hoursRow, candidates, dayBookings, dayBlocks } = await loadDayContext(
    salon,
    dateStr,
    stylistId,
    allowed,
    options?.excludeBookingId,
  );
  if (!hoursRow || candidates.length === 0) return [];

  const salonHours: DayHours = {
    opensAt: hoursRow.opensAt,
    closesAt: hoursRow.closesAt,
    breakStartsAt: hoursRow.breakStartsAt,
    breakEndsAt: hoursRow.breakEndsAt,
  };
  const stylistHrs = await loadStylistHours(
    candidates.map((s) => s.id),
    localWeekday(dateStr),
  );
  const minStartMin = minStartForToday(salon, dateStr);

  const byTime = new Map<number, string[]>();
  for (const stylist of candidates) {
    if (!isWithinStylistAdvanceWindow(stylist, dateStr, salon.timezone)) continue;
    // Effective hours: a stylist's own schedule overrides the salon's; a stylist
    // with a custom schedule but no row for this weekday simply doesn't work it.
    let hours = salonHours;
    if (stylistHrs.custom.has(stylist.id)) {
      const own = stylistHrs.byStylist.get(stylist.id);
      if (!own) continue;
      hours = own;
    }
    const starts = computeAvailableStartTimes({
      hours,
      durationMinutes: service.durationMinutes,
      busy: [
        ...busyFor(stylist.id, dayBookings, salon.timezone),
        ...blocksFor(stylist.id, dayBlocks, salon.timezone),
      ],
      granularityMinutes: salon.slotGranularityMinutes,
      minStartMin,
    });
    for (const start of starts) {
      const ids = byTime.get(start) ?? [];
      ids.push(stylist.id);
      byTime.set(start, ids);
    }
  }

  return [...byTime.entries()]
    .sort(([a], [b]) => a - b)
    .map(([min, stylistIds]) => ({ time: minutesToTimeString(min), stylistIds }));
}

export class SlotTakenError extends Error {
  constructor() {
    super('slot_taken');
  }
}

export class CustomerDailyLimitError extends Error {
  constructor() {
    super('stylist_daily_limit');
  }
}

/** Drizzle wraps driver errors in DrizzleQueryError; the PG code lives in the cause chain. */
export function pgErrorCode(err: unknown): string | undefined {
  let current = err;
  while (typeof current === 'object' && current !== null) {
    const { code, cause } = current as { code?: string; cause?: unknown };
    if (code) return code;
    current = cause;
  }
  return undefined;
}

function isExclusionViolation(err: unknown): boolean {
  return pgErrorCode(err) === '23P01';
}

export interface CreateBookingArgs {
  salon: Salon;
  service: Service;
  dateStr: string;
  time: string;
  stylistId: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  customerLang: 'ca' | 'es';
  /** Set for customer bookings; owner-created phone/walk-in bookings stay null. */
  customerId?: string | null;
}

/**
 * Race-safe booking creation. The slot is re-validated for a friendly 409,
 * but the authoritative guard is the Postgres exclusion constraint on
 * (stylist_id, tstzrange) — on conflict we retry with the next free stylist
 * ("any" mode) or surface SlotTakenError.
 */
export async function createBooking(args: CreateBookingArgs): Promise<Booking> {
  const db = getDb();
  const { salon, service, dateStr, time, stylistId } = args;

  const slots = await getDayAvailability(salon, service, dateStr, stylistId ?? undefined);
  const slot = slots.find((s) => s.time === time);
  if (!slot) throw new SlotTakenError();

  const startMin = timeStringToMinutes(time);
  const startsAt = new Date(localToUtcIso(dateStr, startMin, salon.timezone));
  const endsAt = new Date(
    localToUtcIso(dateStr, startMin + service.durationMinutes, salon.timezone),
  );

  // "Any stylist": spread load by booking count that day, ascending.
  let candidateIds = slot.stylistIds;
  if (!stylistId && candidateIds.length > 1) {
    const { dayBookings } = await loadDayContext(salon, dateStr);
    const counts = new Map<string, number>();
    for (const b of dayBookings) counts.set(b.stylistId, (counts.get(b.stylistId) ?? 0) + 1);
    candidateIds = [...candidateIds].sort((a, b) => (counts.get(a) ?? 0) - (counts.get(b) ?? 0));
  }

  let dailyLimitHit = false;
  const { from, to } = dayUtcRange(dateStr, salon.timezone);
  for (const candidateId of candidateIds) {
    const candidate = await db.query.stylists.findFirst({ where: eq(stylists.id, candidateId) });
    if (args.customerId && candidate?.maxCustomerBookingsPerDay != null) {
      const [aggregate] = await db
        .select({ total: count() })
        .from(bookings)
        .where(
          and(
            eq(bookings.customerId, args.customerId),
            eq(bookings.stylistId, candidateId),
            eq(bookings.status, 'confirmed'),
            gte(bookings.startsAt, from),
            lt(bookings.startsAt, to),
          ),
        );
      if ((aggregate?.total ?? 0) >= candidate.maxCustomerBookingsPerDay) {
        dailyLimitHit = true;
        continue;
      }
    }
    try {
      const [created] = await db
        .insert(bookings)
        .values({
          salonId: salon.id,
          stylistId: candidateId,
          serviceId: service.id,
          customerName: args.customerName,
          customerPhone: args.customerPhone,
          customerEmail: args.customerEmail,
          customerLang: args.customerLang,
          customerId: args.customerId ?? null,
          startsAt,
          endsAt,
          cancelToken: randomBytes(24).toString('base64url'),
        })
        .returning();
      if (created) return created;
    } catch (err) {
      if (isExclusionViolation(err)) continue;
      throw err;
    }
  }
  if (dailyLimitHit) throw new CustomerDailyLimitError();
  throw new SlotTakenError();
}

/** Hide the salon-internal stylist ids; pick what public consumers may see. */
export function toPublicStylist(s: Stylist) {
  return { id: s.id, name: s.name };
}
