import { describe, expect, it } from 'vitest';
import { serviceOptionSchema, serviceSchema, waitlistJoinSchema } from './schemas';

describe('service schemas', () => {
  it('accepts service durations in five-minute intervals', () => {
    expect(
      serviceSchema.safeParse({ name: 'Corte', durationMinutes: 35, priceCents: 1_699 }).success,
    ).toBe(true);
    expect(
      serviceSchema.safeParse({ name: 'Corte', durationMinutes: 37, priceCents: 1_699 }).success,
    ).toBe(false);
  });

  it('allows zero-duration extras but requires variants to last at least five minutes', () => {
    expect(
      serviceOptionSchema.safeParse({
        kind: 'extra',
        name: 'Mascarilla',
        durationMinutes: 0,
        priceCents: 300,
      }).success,
    ).toBe(true);
    expect(
      serviceOptionSchema.safeParse({
        kind: 'variant',
        name: 'Cabello largo',
        durationMinutes: 0,
        priceCents: 300,
      }).success,
    ).toBe(false);
  });
});

describe('waitlistJoinSchema', () => {
  const base = {
    slug: 'studio-korttes',
    serviceId: '00000000-0000-4000-8000-000000000001',
    date: '2026-09-01',
  };

  it('accepts a complete date and time range', () => {
    expect(
      waitlistJoinSchema.safeParse({
        ...base,
        dateTo: '2026-09-03',
        timeFrom: '09:00',
        timeTo: '13:00',
      }).success,
    ).toBe(true);
  });

  it('rejects reversed dates and partial time ranges', () => {
    expect(waitlistJoinSchema.safeParse({ ...base, dateTo: '2026-08-31' }).success).toBe(false);
    expect(waitlistJoinSchema.safeParse({ ...base, timeFrom: '09:00' }).success).toBe(false);
  });
});
