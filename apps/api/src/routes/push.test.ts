import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  where: vi.fn(),
}));

vi.mock('@korttes/db', () => ({
  getDb: () => ({ delete: () => ({ where: mocks.where }) }),
  pushSubscriptions: { endpoint: 'endpoint', authUserId: 'authUserId' },
}));
vi.mock('drizzle-orm', () => ({
  eq: (column: string, value: string) => ({ column, value }),
  and: (...conditions: unknown[]) => conditions,
}));
vi.mock('../middleware/auth.js', () => ({
  requireAuth: async (
    c: { set: (key: string, value: string) => void },
    next: () => Promise<void>,
  ) => {
    c.set('authUserId', 'user-1');
    await next();
  },
}));

import { pushRoutes } from './push.js';

describe('push subscription ownership', () => {
  beforeEach(() => mocks.where.mockReset());

  it('scopes unsubscribe to the authenticated user and endpoint', async () => {
    const response = await pushRoutes.request('/unsubscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: 'https://push.example/subscription' }),
    });

    expect(response.status).toBe(200);
    expect(mocks.where).toHaveBeenCalledWith([
      { column: 'endpoint', value: 'https://push.example/subscription' },
      { column: 'authUserId', value: 'user-1' },
    ]);
  });
});
