import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  excludedBookingId: null as string | null,
  findBookings: vi.fn(),
}));

function resolvedChain<T>(value: T) {
  const promise = Promise.resolve(value);
  const result = Object.assign(promise, { limit: () => promise });
  const chain = {
    from: () => chain,
    where: () => result,
  };
  return chain;
}

vi.mock('@korttes/db', () => {
  const column = (name: string) => ({ name });
  return {
    bookings: {
      id: column('booking.id'),
      salonId: column('booking.salonId'),
      status: column('booking.status'),
      stylistId: column('booking.stylistId'),
      startsAt: column('booking.startsAt'),
    },
    openingHours: { salonId: column('hours.salonId'), weekday: column('hours.weekday') },
    salonClosures: {
      id: column('closure.id'),
      salonId: column('closure.salonId'),
      date: column('closure.date'),
    },
    serviceStylists: { serviceId: column('link.serviceId'), stylistId: column('link.stylistId') },
    slotHolds: {
      salonId: column('hold.salonId'),
      stylistId: column('hold.stylistId'),
      startsAt: column('hold.startsAt'),
      endsAt: column('hold.endsAt'),
      expiresAt: column('hold.expiresAt'),
      token: column('hold.token'),
    },
    stylistHours: { stylistId: column('stylistHours.stylistId') },
    stylists: {
      id: column('stylist.id'),
      salonId: column('stylist.salonId'),
      isActive: column('stylist.isActive'),
    },
    timeBlocks: {
      salonId: column('block.salonId'),
      startsAt: column('block.startsAt'),
      endsAt: column('block.endsAt'),
    },
    teamLeaveRequests: {
      salonId: column('leave.salonId'),
      stylistId: column('leave.stylistId'),
      status: column('leave.status'),
      startsOn: column('leave.startsOn'),
      endsOn: column('leave.endsOn'),
    },
    getDb: () => ({
      select: () => resolvedChain([]),
      query: {
        openingHours: {
          findFirst: async () => ({
            opensAt: '09:00',
            closesAt: '18:00',
            breakStartsAt: null,
            breakEndsAt: null,
          }),
        },
        stylists: {
          findMany: async () => [{ id: 'stylist-1', sortOrder: 0 }],
        },
        bookings: {
          findMany: mocks.findBookings,
        },
        timeBlocks: {
          findMany: async () => [],
        },
        slotHolds: {
          findMany: async () => [],
        },
      },
    }),
  };
});

vi.mock('drizzle-orm', () => ({
  and: (...conditions: unknown[]) => conditions,
  eq: (column: unknown, value: unknown) => ({ column, value, op: 'eq' }),
  gt: (column: unknown, value: unknown) => ({ column, value, op: 'gt' }),
  gte: (column: unknown, value: unknown) => ({ column, value, op: 'gte' }),
  inArray: (column: unknown, value: unknown) => ({ column, value, op: 'in' }),
  lt: (column: unknown, value: unknown) => ({ column, value, op: 'lt' }),
  lte: (column: unknown, value: unknown) => ({ column, value, op: 'lte' }),
  ne: (column: unknown, value: string) => {
    mocks.excludedBookingId = value;
    return { column, value, op: 'ne' };
  },
}));

import { getDayAvailability } from './booking.js';

describe('reschedule availability', () => {
  beforeEach(() => {
    mocks.excludedBookingId = null;
    mocks.findBookings.mockReset();
    mocks.findBookings.mockImplementation(async () =>
      mocks.excludedBookingId
        ? []
        : [
            {
              id: 'booking-1',
              stylistId: 'stylist-1',
              startsAt: new Date('2026-08-24T11:00:00Z'),
              endsAt: new Date('2026-08-24T12:00:00Z'),
              status: 'confirmed',
            },
          ],
    );
  });

  it('excludes the current booking while preserving every other availability rule', async () => {
    const salon = {
      id: 'salon-1',
      timezone: 'Europe/Madrid',
      slotGranularityMinutes: 5,
    } as Parameters<typeof getDayAvailability>[0];
    const service = { id: 'service-1', durationMinutes: 60 } as Parameters<
      typeof getDayAvailability
    >[1];

    const occupied = await getDayAvailability(salon, service, '2026-08-24', 'stylist-1');
    expect(occupied.some((slot) => slot.time === '09:05')).toBe(true);
    expect(occupied.some((slot) => slot.time === '13:00')).toBe(false);
    expect(occupied.some((slot) => slot.time === '14:00')).toBe(true);

    mocks.excludedBookingId = null;
    const moving = await getDayAvailability(salon, service, '2026-08-24', 'stylist-1', {
      excludeBookingId: 'booking-1',
    });
    expect(mocks.excludedBookingId).toBe('booking-1');
    expect(moving.some((slot) => slot.time === '13:00')).toBe(true);
  });
});
