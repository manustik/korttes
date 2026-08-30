import type { Promotion } from '@korttes/db';
import { describe, expect, it } from 'vitest';
import { isPromotionApplicable } from './service-selection.js';

function promotion(overrides: Partial<Promotion> = {}): Promotion {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    salonId: '00000000-0000-4000-8000-000000000002',
    serviceId: null,
    name: 'Horas tranquilas',
    kind: 'low_demand',
    discountPercent: 10,
    discountCents: null,
    daysOfWeek: [],
    startsAtTime: null,
    endsAtTime: null,
    startsOn: null,
    endsOn: null,
    maxLeadHours: null,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

const appointment = {
  date: '2026-08-31',
  time: '10:30',
  timezone: 'Europe/Madrid',
};

describe('isPromotionApplicable', () => {
  it('accepts an active promotion inside its service, date, weekday and time window', () => {
    expect(
      isPromotionApplicable(
        promotion({
          serviceId: 'service-a',
          startsOn: '2026-08-01',
          endsOn: '2026-09-30',
          daysOfWeek: [1],
          startsAtTime: '09:00:00',
          endsAtTime: '12:00:00',
        }),
        'service-a',
        appointment,
      ),
    ).toBe(true);
  });

  it('rejects inactive, wrong-service and out-of-window promotions', () => {
    expect(isPromotionApplicable(promotion({ isActive: false }), 'service-a', appointment)).toBe(
      false,
    );
    expect(
      isPromotionApplicable(promotion({ serviceId: 'service-b' }), 'service-a', appointment),
    ).toBe(false);
    expect(
      isPromotionApplicable(
        promotion({ daysOfWeek: [2], startsAtTime: '11:00:00' }),
        'service-a',
        appointment,
      ),
    ).toBe(false);
  });

  it('applies last-minute offers only inside the configured lead window', () => {
    const offer = promotion({ kind: 'last_minute', maxLeadHours: 24 });
    expect(
      isPromotionApplicable(offer, 'service-a', appointment, new Date('2026-08-30T10:00:00Z')),
    ).toBe(true);
    expect(
      isPromotionApplicable(offer, 'service-a', appointment, new Date('2026-08-29T10:00:00Z')),
    ).toBe(false);
    expect(
      isPromotionApplicable(offer, 'service-a', appointment, new Date('2026-08-31T09:00:01Z')),
    ).toBe(false);
  });
});
