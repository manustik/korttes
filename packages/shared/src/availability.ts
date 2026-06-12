import { timeStringToMinutes } from './time';

/** Minimum notice for same-day bookings, in minutes. */
export const BOOKING_LEAD_TIME_MINUTES = 15;
/** How far ahead a booking can be made, in days. */
export const BOOKING_MAX_DAYS_AHEAD = 60;

export interface DayHours {
  /** "HH:mm" wall-clock times in the salon timezone. */
  opensAt: string;
  closesAt: string;
  breakStartsAt: string | null;
  breakEndsAt: string | null;
}

/** Occupied interval in minutes from local midnight. */
export interface BusyInterval {
  startMin: number;
  endMin: number;
}

export interface AvailabilityOptions {
  /** Opening hours for the day; null means closed. */
  hours: DayHours | null;
  durationMinutes: number;
  /** Existing confirmed bookings for ONE stylist on that day. */
  busy: BusyInterval[];
  granularityMinutes: number;
  /** Earliest allowed start (local minutes); set to now+lead when date is today. */
  minStartMin?: number;
}

function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

/**
 * Pure slot computation: returns sorted start times (minutes from local
 * midnight) where a service of `durationMinutes` fits within opening hours,
 * outside the break, and clear of every busy interval.
 */
export function computeAvailableStartTimes(opts: AvailabilityOptions): number[] {
  const { hours, durationMinutes, busy, granularityMinutes, minStartMin } = opts;
  if (!hours || durationMinutes <= 0 || granularityMinutes <= 0) return [];

  const opensMin = timeStringToMinutes(hours.opensAt);
  const closesMin = timeStringToMinutes(hours.closesAt);
  if (closesMin <= opensMin) return [];

  const blocked: BusyInterval[] = [...busy];
  if (hours.breakStartsAt && hours.breakEndsAt) {
    blocked.push({
      startMin: timeStringToMinutes(hours.breakStartsAt),
      endMin: timeStringToMinutes(hours.breakEndsAt),
    });
  }

  const firstCandidate = Math.ceil(opensMin / granularityMinutes) * granularityMinutes;
  const result: number[] = [];
  for (
    let start = firstCandidate;
    start + durationMinutes <= closesMin;
    start += granularityMinutes
  ) {
    if (minStartMin !== undefined && start < minStartMin) continue;
    const end = start + durationMinutes;
    if (blocked.some((b) => overlaps(start, end, b.startMin, b.endMin))) continue;
    result.push(start);
  }
  return result;
}
