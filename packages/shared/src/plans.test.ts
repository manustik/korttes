import { describe, expect, it } from 'vitest';
import { bookingMonthRange, currentBookingMonth, hasProPlan, salonPlan } from './plans';

describe('plan entitlement', () => {
  const now = new Date('2026-10-10T12:00:00Z');
  const active = { subscriptionStatus: 'active', currentPeriodEnd: '2026-11-10T12:00:00Z' };
  it('requires a paid active period in the future', () => {
    expect(hasProPlan(active, now)).toBe(true);
    for (const subscriptionStatus of ['none', 'past_due', 'canceled'])
      expect(salonPlan({ ...active, subscriptionStatus }, now)).toBe('free');
    expect(hasProPlan({ ...active, currentPeriodEnd: now }, now)).toBe(false);
    expect(hasProPlan({ ...active, currentPeriodEnd: null }, now)).toBe(false);
    expect(hasProPlan({ ...active, currentPeriodEnd: 'invalid' }, now)).toBe(false);
    expect(hasProPlan({ ...active, accessSuspended: true }, now)).toBe(false);
  });
  it('uses calendar months in the salon timezone, including DST and year transitions', () => {
    expect(bookingMonthRange('2026-10', 'Europe/Madrid')).toEqual({
      from: new Date('2026-09-30T22:00:00Z'),
      to: new Date('2026-10-31T23:00:00Z'),
    });
    expect(bookingMonthRange('2026-12', 'Europe/Madrid').to).toEqual(
      new Date('2026-12-31T23:00:00Z'),
    );
    expect(currentBookingMonth('Europe/Madrid', new Date('2026-09-30T22:30:00Z'))).toBe('2026-10');
    expect(() => bookingMonthRange('2026-13', 'Europe/Madrid')).toThrow('invalid_month');
  });
});
