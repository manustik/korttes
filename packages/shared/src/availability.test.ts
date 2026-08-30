import { describe, expect, it } from 'vitest';
import { computeAvailableStartTimes } from './availability';
import { localToUtcIso, minutesToTimeString, utcToLocalMinutes } from './time';

const HOURS = {
  opensAt: '09:00',
  closesAt: '19:00',
  breakStartsAt: '13:00',
  breakEndsAt: '15:00',
};

describe('computeAvailableStartTimes', () => {
  it('returns empty for a closed day', () => {
    expect(
      computeAvailableStartTimes({
        hours: null,
        durationMinutes: 30,
        busy: [],
        granularityMinutes: 15,
      }),
    ).toEqual([]);
  });

  it('generates slots within opening hours, excluding the break', () => {
    const slots = computeAvailableStartTimes({
      hours: HOURS,
      durationMinutes: 30,
      busy: [],
      granularityMinutes: 15,
    });
    expect(slots[0]).toBe(9 * 60);
    // Last morning slot must END by break start (12:30 + 30 = 13:00).
    expect(slots).toContain(12 * 60 + 30);
    expect(slots).not.toContain(12 * 60 + 45);
    expect(slots).not.toContain(13 * 60);
    expect(slots).not.toContain(14 * 60 + 45);
    expect(slots).toContain(15 * 60);
    // Last slot of the day ends exactly at close.
    expect(slots.at(-1)).toBe(18 * 60 + 30);
  });

  it('rejects slots whose duration overflows closing time', () => {
    const slots = computeAvailableStartTimes({
      hours: { ...HOURS, breakStartsAt: null, breakEndsAt: null },
      durationMinutes: 90,
      busy: [],
      granularityMinutes: 15,
    });
    expect(slots.at(-1)).toBe(17 * 60 + 30); // 17:30 + 90 = 19:00
  });

  it('excludes overlaps with busy intervals (edge-touching is allowed)', () => {
    const slots = computeAvailableStartTimes({
      hours: { ...HOURS, breakStartsAt: null, breakEndsAt: null },
      durationMinutes: 30,
      busy: [{ startMin: 10 * 60, endMin: 10 * 60 + 30 }],
      granularityMinutes: 15,
    });
    expect(slots).toContain(9 * 60 + 30); // ends 10:00, touching is fine
    expect(slots).not.toContain(9 * 60 + 45);
    expect(slots).not.toContain(10 * 60);
    expect(slots).not.toContain(10 * 60 + 15);
    expect(slots).toContain(10 * 60 + 30); // starts when busy ends
  });

  it('blocks every start time occupied by the full service duration', () => {
    const slots = computeAvailableStartTimes({
      hours: { opensAt: '09:00', closesAt: '18:00', breakStartsAt: null, breakEndsAt: null },
      durationMinutes: 60,
      busy: [{ startMin: 13 * 60, endMin: 14 * 60 }],
      granularityMinutes: 15,
    });

    expect(slots).toContain(12 * 60); // Ends exactly when the booking starts.
    expect(slots).not.toContain(12 * 60 + 15);
    expect(slots).not.toContain(12 * 60 + 30);
    expect(slots).not.toContain(12 * 60 + 45);
    expect(slots).not.toContain(13 * 60);
    expect(slots).not.toContain(13 * 60 + 15);
    expect(slots).not.toContain(13 * 60 + 30);
    expect(slots).not.toContain(13 * 60 + 45);
    expect(slots).toContain(14 * 60); // Starts exactly when the booking ends.
  });

  it('respects minStartMin (same-day lead time)', () => {
    const slots = computeAvailableStartTimes({
      hours: HOURS,
      durationMinutes: 30,
      busy: [],
      granularityMinutes: 15,
      minStartMin: 11 * 60 + 5,
    });
    expect(slots[0]).toBe(11 * 60 + 15);
  });

  it('aligns first candidate to granularity when opening is off-grid', () => {
    const slots = computeAvailableStartTimes({
      hours: { opensAt: '09:10', closesAt: '11:00', breakStartsAt: null, breakEndsAt: null },
      durationMinutes: 30,
      busy: [],
      granularityMinutes: 15,
    });
    expect(slots[0]).toBe(9 * 60 + 15);
  });

  it('generates bookable starts every five minutes', () => {
    const slots = computeAvailableStartTimes({
      hours: { opensAt: '09:00', closesAt: '10:00', breakStartsAt: null, breakEndsAt: null },
      durationMinutes: 20,
      busy: [],
      granularityMinutes: 5,
    });
    expect(slots).toEqual([
      9 * 60,
      9 * 60 + 5,
      9 * 60 + 10,
      9 * 60 + 15,
      9 * 60 + 20,
      9 * 60 + 25,
      9 * 60 + 30,
      9 * 60 + 35,
      9 * 60 + 40,
    ]);
  });
});

describe('time helpers', () => {
  it('round-trips local minutes through UTC (CET winter)', () => {
    const iso = localToUtcIso('2026-01-15', 10 * 60, 'Europe/Madrid');
    expect(iso).toBe('2026-01-15T09:00:00.000Z');
    expect(utcToLocalMinutes(iso, 'Europe/Madrid')).toBe(10 * 60);
  });

  it('round-trips across DST (CEST summer)', () => {
    const iso = localToUtcIso('2026-07-15', 10 * 60, 'Europe/Madrid');
    expect(iso).toBe('2026-07-15T08:00:00.000Z');
    expect(utcToLocalMinutes(iso, 'Europe/Madrid')).toBe(10 * 60);
  });

  it('handles the spring-forward transition day', () => {
    // DST in Europe/Madrid starts 2026-03-29 at 02:00 → 03:00.
    const iso = localToUtcIso('2026-03-29', 10 * 60, 'Europe/Madrid');
    expect(utcToLocalMinutes(iso, 'Europe/Madrid')).toBe(10 * 60);
  });

  it('formats minutes as HH:mm', () => {
    expect(minutesToTimeString(9 * 60 + 5)).toBe('09:05');
    expect(minutesToTimeString(18 * 60 + 30)).toBe('18:30');
  });
});
