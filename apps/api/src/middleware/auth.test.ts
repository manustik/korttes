import { Hono } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  findSalon: vi.fn(),
  getUser: vi.fn(),
}));

vi.mock('@korttes/db', () => ({
  getDb: () => ({ query: { salons: { findFirst: mocks.findSalon } } }),
  salons: { authUserId: {} },
}));
vi.mock('@korttes/shared/env', () => ({
  env: { SUPERADMIN_EMAIL: 'admin@korttes.com' },
}));
vi.mock('drizzle-orm', () => ({ eq: vi.fn(() => ({})) }));
vi.mock('../lib/supabase.js', () => ({
  getSupabaseAdmin: () => ({ auth: { getUser: mocks.getUser } }),
}));

import {
  type AuthVariables,
  requireAuth,
  requireSalon,
  requireSuperadmin,
} from './auth.js';

function testApp(options: { salon?: boolean; superadmin?: boolean } = {}) {
  const app = new Hono<{ Variables: AuthVariables }>();
  app.use('*', requireAuth);
  if (options.salon) app.use('*', requireSalon);
  if (options.superadmin) app.use('*', requireSuperadmin);
  app.get('/', (c) =>
    c.json({
      userId: c.get('authUserId'),
      email: c.get('authEmail'),
      salonId: c.get('salon')?.id ?? null,
    }),
  );
  return app;
}

describe('authentication middleware', () => {
  beforeEach(() => {
    mocks.findSalon.mockReset();
    mocks.getUser.mockReset();
  });

  it('rejects a request without a bearer token', async () => {
    const response = await testApp().request('/');
    expect(response.status).toBe(401);
  });

  it('rejects an invalid Supabase token', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: new Error('invalid') });
    const response = await testApp().request('/', {
      headers: { Authorization: 'Bearer invalid' },
    });
    expect(response.status).toBe(401);
  });

  it('allows an authenticated customer without provisioning a salon', async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: { id: 'user-1', email: 'client@example.com' } },
      error: null,
    });
    mocks.findSalon.mockResolvedValue(null);

    const response = await testApp().request('/', {
      headers: { Authorization: 'Bearer valid' },
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      userId: 'user-1',
      email: 'client@example.com',
      salonId: null,
    });
  });

  it('blocks salon routes when the authenticated user owns no salon', async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: { id: 'user-1', email: 'client@example.com' } },
      error: null,
    });
    mocks.findSalon.mockResolvedValue(null);

    const response = await testApp({ salon: true }).request('/', {
      headers: { Authorization: 'Bearer valid' },
    });
    expect(response.status).toBe(403);
  });

  it('provides only the salon owned by the verified auth user', async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: { id: 'owner-1', email: 'owner@example.com' } },
      error: null,
    });
    mocks.findSalon.mockResolvedValue({ id: 'salon-1' });

    const response = await testApp({ salon: true }).request('/', {
      headers: { Authorization: 'Bearer valid' },
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as { salonId: string | null };
    expect(body.salonId).toBe('salon-1');
  });

  it('allows only the configured verified superadmin email', async () => {
    mocks.getUser.mockResolvedValue({
      data: { user: { id: 'admin-1', email: 'ADMIN@KORTTES.COM' } },
      error: null,
    });
    mocks.findSalon.mockResolvedValue(null);

    const allowed = await testApp({ superadmin: true }).request('/', {
      headers: { Authorization: 'Bearer valid' },
    });
    expect(allowed.status).toBe(200);

    mocks.getUser.mockResolvedValue({
      data: { user: { id: 'other-1', email: 'other@example.com' } },
      error: null,
    });
    const rejected = await testApp({ superadmin: true }).request('/', {
      headers: { Authorization: 'Bearer valid' },
    });
    expect(rejected.status).toBe(403);
  });
});
