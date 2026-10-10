import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  findSalon: vi.fn(),
  getUser: vi.fn(),
}));

vi.mock('@korttes/db', () => {
  const table = new Proxy({}, { get: (_target, property) => String(property) });
  return {
    bookings: table,
    customerNotes: table,
    customers: table,
    loyaltyRedemptions: table,
    openingHours: table,
    reviews: table,
    salonBlocks: table,
    salonClosures: table,
    salons: table,
    serviceStylists: table,
    services: table,
    stylistHours: table,
    stylists: table,
    timeBlocks: table,
    workers: table,
    getDb: () => ({
      query: {
        salons: { findFirst: mocks.findSalon },
        openingHours: { findMany: async () => [] },
      },
    }),
  };
});
vi.mock('@korttes/shared/env', () => ({
  env: { SUPERADMIN_EMAIL: 'admin@korttes.com' },
}));
vi.mock('drizzle-orm', () => ({
  and: (...conditions: unknown[]) => conditions,
  asc: (value: unknown) => value,
  count: () => 0,
  desc: (value: unknown) => value,
  eq: (column: unknown, value: unknown) => ({ column, value }),
  gt: (column: unknown, value: unknown) => ({ column, value }),
  gte: (column: unknown, value: unknown) => ({ column, value }),
  inArray: (column: unknown, value: unknown) => ({ column, value }),
  isNotNull: (column: unknown) => column,
  lt: (column: unknown, value: unknown) => ({ column, value }),
  sql: Object.assign((parts: TemplateStringsArray) => parts.join(''), {
    raw: (value: string) => value,
  }),
}));
vi.mock('../lib/supabase.js', () => ({
  getSupabaseAdmin: () => ({ auth: { getUser: mocks.getUser } }),
}));

import { adminRoutes } from './admin.js';

describe('admin subscription boundary', () => {
  beforeEach(() => {
    mocks.getUser.mockResolvedValue({
      data: { user: { id: 'owner-1', email: 'owner@example.com' } },
      error: null,
    });
    mocks.findSalon.mockResolvedValue({
      id: 'salon-1',
      authUserId: 'owner-1',
      subscriptionStatus: 'none',
      currentPeriodEnd: null,
    });
  });

  const headers = { Authorization: 'Bearer valid' };

  it('keeps account and onboarding configuration available before payment', async () => {
    expect((await adminRoutes.request('/me', { headers })).status).toBe(200);
    expect((await adminRoutes.request('/opening-hours', { headers })).status).toBe(200);
  });

  it('requires Pro for advanced endpoints, not for basic booking access', async () => {
    const response = await adminRoutes.request('/stats', { headers });
    expect(response.status).toBe(402);
    expect(await response.text()).toBe('pro_required');
    const invalidBooking = await adminRoutes.request('/bookings?date=bad', { headers });
    expect(invalidBooking.status).toBe(400);
    const upload = await adminRoutes.request('/logo', { method: 'POST', headers });
    expect(upload.status).toBe(400);
  });

  it('keeps administrative suspension separate from billing cancellation', async () => {
    mocks.findSalon.mockResolvedValue({
      id: 'salon-1',
      subscriptionStatus: 'canceled',
      currentPeriodEnd: null,
      accessSuspended: false,
    });
    expect((await adminRoutes.request('/opening-hours', { headers })).status).toBe(200);
    mocks.findSalon.mockResolvedValue({
      id: 'salon-1',
      subscriptionStatus: 'active',
      currentPeriodEnd: new Date('2099-01-01'),
      accessSuspended: true,
    });
    expect((await adminRoutes.request('/opening-hours', { headers })).status).toBe(403);
  });
});
