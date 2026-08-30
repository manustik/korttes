import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ getDb: vi.fn() }));

vi.mock('@korttes/db', () => {
  const table = new Proxy({}, { get: (_target, property) => String(property) });
  return {
    bookings: table,
    customers: table,
    pushSubscriptions: table,
    salons: table,
    workers: table,
    getDb: mocks.getDb,
  };
});
vi.mock('drizzle-orm', () => ({
  and: (...conditions: unknown[]) => conditions,
  eq: (column: unknown, value: unknown) => ({ column, value }),
  gte: (column: unknown, value: unknown) => ({ column, value }),
}));
vi.mock('../middleware/auth.js', () => ({
  requireAuth: async (
    c: { set: (key: string, value: string) => void },
    next: () => Promise<void>,
  ) => {
    c.set('authUserId', 'user-1');
    c.set('authEmail', 'owner@example.com');
    await next();
  },
}));
vi.mock('../lib/stripe.js', () => ({ getStripe: vi.fn() }));
vi.mock('../lib/supabase.js', () => ({ getSupabaseAdmin: vi.fn() }));
vi.mock('../lib/push.js', () => ({ formatWhen: vi.fn(), sendPush: vi.fn() }));

import { accountRoutes } from './account.js';

describe('account deletion confirmation', () => {
  it('rejects a mismatched email before reading or deleting account data', async () => {
    const response = await accountRoutes.request('/', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmation: 'different@example.com' }),
    });

    expect(response.status).toBe(400);
    expect(await response.text()).toBe('confirmation_mismatch');
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
});

describe('account role summary', () => {
  it('returns existing roles without creating a profile', async () => {
    const findSalon = vi.fn().mockResolvedValue({ stripeSubscriptionId: 'sub_123' });
    const findCustomer = vi.fn().mockResolvedValue({ id: 'customer-1' });
    const findWorker = vi.fn().mockResolvedValue(undefined);
    mocks.getDb.mockReturnValue({
      query: {
        salons: { findFirst: findSalon },
        customers: { findFirst: findCustomer },
        workers: { findFirst: findWorker },
      },
    });

    const response = await accountRoutes.request('/');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      email: 'owner@example.com',
      roles: { salon: true, customer: true, worker: false },
      hasSubscription: true,
    });
    expect(findSalon).toHaveBeenCalledOnce();
    expect(findCustomer).toHaveBeenCalledOnce();
    expect(findWorker).toHaveBeenCalledOnce();
  });
});
