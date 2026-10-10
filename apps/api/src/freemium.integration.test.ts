import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => {
  const url = process.env.FREEMIUM_TEST_DATABASE_URL;
  if (url) {
    const parsed = new URL(url);
    if (!['localhost', '127.0.0.1'].includes(parsed.hostname) || !parsed.pathname.endsWith('_test'))
      throw new Error('Use an isolated localhost *_test database only');
    process.env.DATABASE_URL = url;
    process.env.BILLING_MOCK = 'true';
    process.env.SUBSCRIPTION_PRICE_CENTS = '1699';
    process.env.SUPABASE_SECRET_KEY = 'qa-local-only';
    process.env.VITE_SUPABASE_URL = 'https://qa-korttes.supabase.co';
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'qa-key';
    process.env.SKIP_ENV_VALIDATION = 'false';
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.RESEND_API_KEY;
  }
  return { url, users: new Map<string, { id: string; email: string }>() };
});

vi.mock('./lib/supabase.js', () => ({
  getSupabaseAdmin: () => ({
    auth: {
      getUser: async (token: string) => ({
        data: { user: state.users.get(token) ?? null },
        error: state.users.has(token) ? null : new Error('invalid_token'),
      }),
    },
  }),
}));
vi.mock('./lib/push.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/push.js')>()),
  sendPush: async () => undefined,
  sendPushToUser: async () => undefined,
}));

import { getDb, salons, services } from '@korttes/db';
import { localToUtcIso, utcToLocalDateString } from '@korttes/shared';
import { eq } from 'drizzle-orm';
import { app } from './index.js';
import { planSummary } from './lib/plans.js';
import { resolveServiceSelection } from './lib/service-selection.js';

type Fixture = { id: string; stylistId: string; serviceId: string; token: string; slug: string };
const suite = describe.skipIf(!state.url);

suite('freemium against migrated PostgreSQL and the real API', () => {
  let sql: ReturnType<typeof postgres>;
  const ids: string[] = [];
  const customerIds: string[] = [];
  const workerIds: string[] = [];
  const discountIds: string[] = [];
  beforeAll(async () => {
    sql = postgres(state.url as string, { max: 10, prepare: false });
    const rows =
      await sql`SELECT column_name FROM information_schema.columns WHERE table_name = 'salons' AND column_name = 'access_suspended'`;
    expect(rows.length, 'Apply all migrations to the isolated database first').toBe(1);
  });
  afterAll(async () => {
    for (const id of ids) await sql`DELETE FROM salons WHERE id = ${id}`;
    for (const id of customerIds) await sql`DELETE FROM customers WHERE auth_user_id = ${id}`;
    for (const id of workerIds) await sql`DELETE FROM workers WHERE id = ${id}`;
    for (const id of discountIds) await sql`DELETE FROM discount_codes WHERE id = ${id}`;
    await sql.end();
  });

  async function fixture(pro = false): Promise<Fixture> {
    const authId = randomUUID();
    const id = randomUUID();
    const slug = `qa-free-${id}`;
    const token = `qa-${authId}`;
    state.users.set(token, { id: authId, email: `qa-${authId}@example.test` });
    await sql`INSERT INTO salons (id, auth_user_id, name, slug, timezone, subscription_status, current_period_end) VALUES (${id}, ${authId}, 'Free QA', ${slug}, 'Europe/Madrid', ${pro ? 'active' : 'none'}, ${pro ? new Date('2099-01-01') : null})`;
    ids.push(id);
    const [stylist] =
      await sql`INSERT INTO stylists (salon_id, name) VALUES (${id}, 'Alex') RETURNING id`;
    const [service] =
      await sql`INSERT INTO services (salon_id, name, duration_minutes, price_cents) VALUES (${id}, 'Corte a medida', 30, 1500) RETURNING id`;
    await sql`INSERT INTO opening_hours (salon_id, weekday, opens_at, closes_at) SELECT ${id}, day, '00:00'::time, '23:59'::time FROM generate_series(0, 6) day`;
    return { id, token, slug, stylistId: String(stylist?.id), serviceId: String(service?.id) };
  }
  async function insert(
    f: Fixture,
    n: number,
    overrides: { starts?: string; status?: string; stylistId?: string; source?: string } = {},
  ) {
    const start = overrides.starts ?? new Date(Date.UTC(2031, 0, 5, 9, n)).toISOString();
    const end = new Date(new Date(start).getTime() + 60_000).toISOString();
    const [row] =
      await sql`INSERT INTO bookings (salon_id, stylist_id, service_id, customer_name, starts_at, ends_at, status, source, cancel_token) VALUES (${f.id}, ${overrides.stylistId ?? f.stylistId}, ${f.serviceId}, 'QA Client', ${start}, ${end}, ${overrides.status ?? 'confirmed'}, ${overrides.source ?? 'online'}, ${randomUUID()}) RETURNING id`;
    return String(row?.id);
  }
  function request(f: Fixture, path: string, method = 'GET', body?: unknown) {
    return app.request(`/api/v1${path}`, {
      method,
      headers: { authorization: `Bearer ${f.token}`, 'content-type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  }
  async function summary(f: Fixture, month = '2031-01') {
    const salon = await getDb().query.salons.findFirst({ where: eq(salons.id, f.id) });
    if (!salon) throw new Error('fixture_missing');
    return planSummary(salon, month);
  }

  const initialSetup = (slug: string, serviceName = 'Corte QA') => ({
    salon: { name: 'Onboarding QA', slug },
    openingHours: [{ weekday: 1, opensAt: '09:00', closesAt: '18:00' }],
    stylist: { name: 'Alex QA' },
    service: { name: serviceName, durationMinutes: 35, priceCents: 1800 },
  });
  function unprovisioned() {
    const authId = randomUUID();
    const token = `qa-${authId}`;
    state.users.set(token, { id: authId, email: `${token}@example.test` });
    return { authId, token };
  }

  it('provisions a complete Free salon, rejecting unauthenticated and paid-plan injection', async () => {
    const { authId, token } = unprovisioned();
    const f = { token } as Fixture;
    const body = initialSetup(`qa-onboarding-${randomUUID().slice(0, 16)}`);
    expect(
      (
        await app.request('/api/v1/admin/onboarding', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        })
      ).status,
    ).toBe(401);
    expect((await request(f, '/admin/onboarding', 'POST', { ...body, plan: 'pro' })).status).toBe(
      400,
    );
    const response = await request(f, '/admin/onboarding', 'POST', body);
    expect(response.status).toBe(201);
    const { salon } = (await response.json()) as { salon: { id: string } };
    ids.push(salon.id);
    expect(salon).toMatchObject({
      authUserId: authId,
      subscriptionStatus: 'none',
      currentPeriodEnd: null,
      accessSuspended: false,
    });
    const [hours, team, catalog] = await Promise.all([
      sql`SELECT * FROM opening_hours WHERE salon_id = ${salon.id}`,
      sql`SELECT * FROM stylists WHERE salon_id = ${salon.id}`,
      sql`SELECT * FROM services WHERE salon_id = ${salon.id}`,
    ]);
    expect(hours).toHaveLength(1);
    expect(team).toHaveLength(1);
    expect(catalog).toHaveLength(1);
    expect(catalog[0]?.duration_minutes).toBe(35);
    expect((await request(f, '/admin/onboarding', 'POST', body)).status).toBe(409);
  });

  it('rolls back all setup records if the final insert fails, then allows a retry', async () => {
    const { authId, token } = unprovisioned();
    const f = { token } as Fixture;
    const body = initialSetup(`qa-rollback-${randomUUID().slice(0, 16)}`, 'QA Force Rollback');
    await sql`ALTER TABLE services ADD CONSTRAINT qa_onboarding_failure CHECK (name <> 'QA Force Rollback')`;
    try {
      expect((await request(f, '/admin/onboarding', 'POST', body)).status).toBe(500);
      expect(await sql`SELECT id FROM salons WHERE auth_user_id = ${authId}`).toHaveLength(0);
    } finally {
      await sql`ALTER TABLE services DROP CONSTRAINT qa_onboarding_failure`;
    }
    const response = await request(f, '/admin/onboarding', 'POST', body);
    expect(response.status).toBe(201);
    const { salon } = (await response.json()) as { salon: { id: string } };
    ids.push(salon.id);
  });

  it('serializes concurrent account provisioning without duplicate or partial salons', async () => {
    const { authId, token } = unprovisioned();
    const f = { token } as Fixture;
    const responses = await Promise.all(
      [0, 1].map((i) =>
        request(
          f,
          '/admin/onboarding',
          'POST',
          initialSetup(`qa-race-${randomUUID().slice(0, 16)}-${i}`),
        ),
      ),
    );
    expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
    const owned = await sql`SELECT id FROM salons WHERE auth_user_id = ${authId}`;
    expect(owned).toHaveLength(1);
    const salonId = String(owned[0]?.id);
    ids.push(salonId);
    expect(await sql`SELECT id FROM stylists WHERE salon_id = ${salonId}`).toHaveLength(1);
    expect(await sql`SELECT id FROM services WHERE salon_id = ${salonId}`).toHaveLength(1);
  });

  it('enforces 30 across every creation source; cancellation releases one place', async () => {
    const f = await fixture();
    for (let i = 0; i < 30; i++)
      await insert(f, i, { source: ['online', 'phone', 'walk_in', 'admin'][i % 4] });
    expect(await summary(f)).toMatchObject({
      plan: 'free',
      used: 30,
      remaining: 0,
      warning: 'limit_reached',
    });
    await expect(insert(f, 31)).rejects.toMatchObject({ message: 'free_booking_limit' });
    const [first] =
      await sql`SELECT id FROM bookings WHERE salon_id = ${f.id} ORDER BY starts_at LIMIT 1`;
    await sql`UPDATE bookings SET status = 'cancelled' WHERE id = ${first?.id}`;
    await insert(f, 31);
    expect((await summary(f)).used).toBe(30);
  });

  it('onboards without a card or payment and cannot self-grant a paid plan', async () => {
    const authId = randomUUID();
    const token = `signup-${authId}`;
    state.users.set(token, { id: authId, email: `qa-${authId}@example.test` });
    const signup = { token } as Fixture;
    const body = { name: 'Personal Free', slug: `qa-signup-${authId.slice(0, 12)}` };
    expect(
      (await request(signup, '/admin/salon', 'POST', { ...body, assignmentStrategy: 'manual' }))
        .status,
    ).toBe(402);
    const created = await request(signup, '/admin/salon', 'POST', {
      ...body,
      subscriptionStatus: 'active',
      currentPeriodEnd: '2099-01-01',
      accessSuspended: false,
    });
    expect(created.status, await created.clone().text()).toBe(201);
    const { salon } = (await created.json()) as {
      salon: { id: string; subscriptionStatus: string; currentPeriodEnd: null };
    };
    ids.push(salon.id);
    expect(salon).toMatchObject({ subscriptionStatus: 'none', currentPeriodEnd: null });
    expect((await request(signup, '/admin/plan')).status).toBe(200);
    expect((await request(signup, '/admin/stylists', 'POST', { name: 'Owner' })).status).toBe(201);
    const extra = await request(signup, '/admin/stylists', 'POST', { name: 'Second' });
    expect(extra.status).toBe(402);
    expect(await extra.text()).toBe('free_professional_limit');
    const billing = await request(signup, '/billing');
    expect(billing.status).toBe(200);
    expect(await billing.json()).toMatchObject({
      plan: 'free',
      status: 'none',
      hasStripeSubscription: false,
    });
  });

  it('serializes simultaneous attempts for the final place', async () => {
    const f = await fixture();
    for (let i = 0; i < 29; i++) await insert(f, i);
    const attempts = await Promise.allSettled(
      Array.from({ length: 8 }, (_, i) => insert(f, 35 + i)),
    );
    expect(attempts.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(attempts.filter((r) => r.status === 'rejected')).toHaveLength(7);
    expect((await summary(f)).used).toBe(30);
  });

  it('counts completed and no-show, excludes cancelled, and renews by appointment month', async () => {
    const f = await fixture();
    await insert(f, 0, { status: 'completed' });
    await insert(f, 1, { status: 'no_show' });
    await insert(f, 2, { status: 'cancelled' });
    await insert(f, 3, { starts: '2031-01-31T23:10:00Z' }); // Feb 1 in Madrid
    expect((await summary(f)).used).toBe(2);
    expect((await summary(f, '2031-02')).used).toBe(1);
  });

  it('prevents a move into a full month but permits edits within the original month', async () => {
    const f = await fixture();
    for (let i = 0; i < 30; i++) await insert(f, i);
    const bookingId = await insert(f, 0, { starts: '2031-02-05T09:00:00Z' });
    await expect(
      sql`UPDATE bookings SET starts_at = '2031-01-06T09:00:00Z', ends_at = '2031-01-06T09:01:00Z' WHERE id = ${bookingId}`,
    ).rejects.toMatchObject({ message: 'free_booking_limit' });
    const [first] =
      await sql`SELECT id FROM bookings WHERE salon_id = ${f.id} AND starts_at < '2031-02-01' ORDER BY starts_at LIMIT 1`;
    await sql`UPDATE bookings SET starts_at = '2031-01-07T09:00:00Z', ends_at = '2031-01-07T09:01:00Z' WHERE id = ${first?.id}`;
    await sql`UPDATE bookings SET status = 'no_show' WHERE id = ${first?.id}`;
    expect((await summary(f)).used).toBe(30);
  });

  it('allows unlimited Pro and preserves legacy appointments/team on downgrade', async () => {
    const f = await fixture(true);
    const [second] =
      await sql`INSERT INTO stylists (salon_id, name) VALUES (${f.id}, 'Marta') RETURNING id`;
    for (let i = 0; i < 35; i++) await insert(f, i);
    const old = await insert(f, 40, { stylistId: String(second?.id) });
    expect((await summary(f)).limit).toBeNull();
    await sql`UPDATE salons SET current_period_end = now() - interval '1 second' WHERE id = ${f.id}`;
    expect(await summary(f)).toMatchObject({ plan: 'free', used: 36, remaining: 0 });
    await sql`UPDATE bookings SET status = 'completed' WHERE id = ${old}`;
    await sql`UPDATE bookings SET starts_at = '2031-01-08T12:00:00Z', ends_at = '2031-01-08T12:01:00Z' WHERE id = ${old}`;
    await expect(insert(f, 41)).rejects.toMatchObject({ message: 'free_booking_limit' });
    await expect(
      insert(f, 42, { stylistId: String(second?.id), starts: '2031-02-06T12:00:00Z' }),
    ).rejects.toMatchObject({ message: 'free_professional_limit' });
    await sql`UPDATE salons SET free_stylist_id = ${second?.id} WHERE id = ${f.id}`;
    await insert(f, 43, { stylistId: String(second?.id), starts: '2031-02-06T12:00:00Z' });
    expect((await summary(f)).professionals).toHaveLength(2);
  });

  it('limits concurrent creation of bookable professionals, not stored inactive profiles', async () => {
    const f = await fixture();
    await expect(
      sql`INSERT INTO stylists (salon_id, name) VALUES (${f.id}, 'Second')`,
    ).rejects.toMatchObject({ message: 'free_professional_limit' });
    const [inactive] =
      await sql`INSERT INTO stylists (salon_id, name, is_active) VALUES (${f.id}, 'Archived', false) RETURNING id`;
    await expect(
      sql`UPDATE stylists SET is_active = true WHERE id = ${inactive?.id}`,
    ).rejects.toMatchObject({ message: 'free_professional_limit' });
    await sql`UPDATE stylists SET is_active = false WHERE id = ${f.stylistId}`;
    const attempts = await Promise.allSettled([
      sql`UPDATE stylists SET is_active = true WHERE id = ${inactive?.id}`,
      sql`INSERT INTO stylists (salon_id, name) VALUES (${f.id}, 'Racing')`,
    ]);
    expect(attempts.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });

  it('protects advanced routes while allowing basic clients and configuration', async () => {
    const f = await fixture();
    for (const path of [
      '/stats',
      '/analytics',
      '/team',
      '/operations/products',
      '/crm/loyalty-programs',
      '/loyalty',
      '/reviews',
      '/worker-invite',
    ]) {
      const r = await request(f, `/admin${path}`);
      expect(r.status, path).toBe(402);
      expect(await r.text()).toBe('pro_required');
    }
    expect((await request(f, '/admin/opening-hours')).status).toBe(200);
    expect((await request(f, '/admin/crm/clients')).status).toBe(200);
    const newClient = await request(f, '/admin/crm/clients', 'POST', {
      name: 'Cliente Básico',
      phone: '+34711000000',
    });
    expect(newClient.status, await newClient.clone().text()).toBe(201);
    expect(
      (await request(f, '/admin/crm/clients', 'POST', { name: 'VIP', internalNotes: 'Pro data' }))
        .status,
    ).toBe(402);
    expect(
      (await request(f, '/admin/plan/professional', 'PUT', { stylistId: randomUUID() })).status,
    ).toBe(404);
    expect(
      (await request(f, `/admin/stylists/${f.stylistId}`, 'PATCH', { commissionBps: 1000 })).status,
    ).toBe(402);
    expect(
      (await request(f, '/admin/salon', 'PATCH', { assignmentStrategy: 'round_robin' })).status,
    ).toBe(402);
    expect(
      (
        await request(f, '/admin/salon', 'PATCH', {
          name: 'Still Free',
          subscriptionStatus: 'active',
          currentPeriodEnd: '2099-01-01',
          accessSuspended: false,
        })
      ).status,
    ).toBe(200);
    expect((await summary(f)).plan).toBe('free');
    expect(
      (
        await request(f, '/admin/basic-protection', 'PATCH', {
          maxNoShows: 2,
          sanctionMessage: 'Llama al negocio',
        })
      ).status,
    ).toBe(200);
    const page = await request(f, `/public/salons/${f.slug}`);
    expect(page.status).toBe(200);
    expect(await page.json()).toMatchObject({
      salon: { waitlistEnabled: false },
      stylists: [{ id: f.stylistId }],
    });
  });

  it('creates manual and logged-in online bookings on Free; returns actionable limit errors', async () => {
    const f = await fixture();
    const date = utcToLocalDateString(new Date(Date.now() + 2 * 86_400_000), 'Europe/Madrid');
    const body = {
      serviceId: f.serviceId,
      stylistId: f.stylistId,
      date,
      time: '09:00',
      customerName: 'Manual QA',
      customerPhone: '+34711000000',
      source: 'admin',
    };
    const manual = await request(f, '/admin/bookings', 'POST', body);
    expect(manual.status, await manual.clone().text()).toBe(201);
    const customerAuth = randomUUID();
    state.users.set(`customer-${customerAuth}`, {
      id: customerAuth,
      email: `qa-${customerAuth}@example.test`,
    });
    customerIds.push(customerAuth);
    const cf = { ...f, token: `customer-${customerAuth}` };
    const online = await request(cf, '/public/bookings', 'POST', {
      ...body,
      slug: f.slug,
      time: '10:00',
      source: undefined,
    });
    expect(online.status, await online.clone().text()).toBe(201);
    const onlineBody = (await online.json()) as {
      booking: { id: string; confirmationStatus: string };
      cancelToken: string;
    };
    expect(onlineBody.cancelToken).toBeTruthy();
    expect(onlineBody.booking.confirmationStatus).toBe('not_required');
    for (let i = 0; i < 28; i++)
      await insert(f, i, { starts: localToUtcIso(date, 12 * 60 + i, 'Europe/Madrid') });
    const full = await request(f, '/admin/bookings', 'POST', { ...body, time: '11:00' });
    expect(full.status).toBe(409);
    expect(await full.text()).toBe('free_booking_limit');
    const availability = await request(
      f,
      `/public/salons/${f.slug}/availability?serviceId=${f.serviceId}&date=${date}`,
    );
    expect(availability.status).toBe(200);
    expect(await availability.json()).toMatchObject({
      date,
      bookingLimitReached: true,
      slots: [],
      selection: { durationMinutes: 30 },
    });
    expect(
      (
        await request(cf, '/public/waitlist', 'POST', {
          slug: f.slug,
          serviceId: f.serviceId,
          date,
        })
      ).status,
    ).toBe(402);
    const cancelled = await request(cf, `/me/bookings/${onlineBody.booking.id}/cancel`, 'POST', {
      reason: 'Cambio de planes',
    });
    expect(cancelled.status, await cancelled.clone().text()).toBe(200);
    expect((await summary(f, date.slice(0, 7))).used).toBe(29);
    const replacement = await request(f, '/admin/bookings', 'POST', { ...body, time: '11:00' });
    expect(replacement.status, await replacement.clone().text()).toBe(201);
  });

  it('pauses saved service promotions on Free and restores them with Pro', async () => {
    const f = await fixture(true);
    await sql`INSERT INTO promotions (salon_id, service_id, name, kind, discount_percent) VALUES (${f.id}, ${f.serviceId}, 'Saved promotion', 'low_demand', 20)`;
    const service = await getDb().query.services.findFirst({ where: eq(services.id, f.serviceId) });
    if (!service) throw new Error('fixture_service_missing');
    const quote = () =>
      resolveServiceSelection({
        salonId: f.id,
        service,
        appointment: { date: '2031-01-05', time: '09:00', timezone: 'Europe/Madrid' },
      });
    expect((await quote()).priceCents).toBe(1200);
    await sql`UPDATE salons SET current_period_end = now() - interval '1 second' WHERE id = ${f.id}`;
    expect((await quote()).priceCents).toBe(1500);
    await sql`UPDATE salons SET current_period_end = '2099-01-01' WHERE id = ${f.id}`;
    expect((await quote()).priceCents).toBe(1200);
  });

  it('keeps worker appointments after downgrade but requires Pro for worker analytics', async () => {
    const f = await fixture(true);
    const authId = randomUUID();
    const workerId = randomUUID();
    workerIds.push(workerId);
    const token = `worker-${authId}`;
    state.users.set(token, { id: authId, email: `qa-${authId}@example.test` });
    await sql`INSERT INTO workers (id, auth_user_id, uid, name) VALUES (${workerId}, ${authId}, ${workerId}, 'Worker QA')`;
    await sql`UPDATE stylists SET worker_id = ${workerId} WHERE id = ${f.stylistId}`;
    await insert(f, 0);
    await sql`UPDATE salons SET current_period_end = now() - interval '1 second' WHERE id = ${f.id}`;
    const worker = { ...f, token };
    const profile = await request(worker, '/worker/me');
    expect(profile.status).toBe(200);
    expect(await profile.json()).toMatchObject({ salons: [{ pro: false }] });
    const agenda = await request(worker, '/worker/bookings');
    expect(agenda.status).toBe(200);
    expect(((await agenda.json()) as { bookings: unknown[] }).bookings).toHaveLength(1);
    expect((await request(worker, `/worker/salons/${f.stylistId}/stats`)).status).toBe(402);
  });

  it('never lets a billing state bypass an administrative suspension', async () => {
    const f = await fixture(true);
    await sql`UPDATE salons SET access_suspended = true WHERE id = ${f.id}`;
    expect((await request(f, '/admin/opening-hours')).status).toBe(403);
    expect((await request(f, `/public/salons/${f.slug}`)).status).toBe(404);
    await expect(insert(f, 0)).rejects.toMatchObject({ message: 'salon_suspended' });
  });

  it('upgrades explicitly with or without a promotion, keeps the paid period after cancel, then returns to Free', async () => {
    const f = await fixture();
    const code = `QA${randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase()}`;
    const [discount] =
      await sql`INSERT INTO discount_codes (code, kind, value, duration_months) VALUES (${code}, 'percent', 100, 1) RETURNING id`;
    discountIds.push(String(discount?.id));
    const preview = await request(f, '/billing/discount', 'POST', { code });
    expect(await preview.json()).toMatchObject({ valid: true, finalCents: 0, durationMonths: 1 });
    expect((await summary(f)).plan).toBe('free');
    const checkout = await request(f, '/billing/checkout', 'POST', { code });
    expect(checkout.status, await checkout.clone().text()).toBe(200);
    expect(await checkout.json()).toMatchObject({ mock: true, amountCents: 0 });
    expect((await summary(f)).plan).toBe('pro');
    expect(await (await request(f, '/billing/discount', 'POST', { code })).json()).toEqual({
      valid: false,
    });
    expect((await request(f, '/billing/cancel', 'POST')).status).toBe(200);
    expect(await (await request(f, '/billing')).json()).toMatchObject({
      plan: 'pro',
      cancelAtPeriodEnd: true,
    });
    await sql`UPDATE salons SET current_period_end = now() - interval '1 second' WHERE id = ${f.id}`;
    expect((await summary(f)).plan).toBe('free');
    expect((await request(f, '/admin/opening-hours')).status).toBe(200);
    const reactivated = await request(f, '/billing/checkout', 'POST', {});
    expect(reactivated.status).toBe(200);
    expect(await reactivated.json()).toMatchObject({ mock: true, amountCents: 1699 });
    expect(await (await request(f, '/billing')).json()).toMatchObject({
      plan: 'pro',
      cancelAtPeriodEnd: false,
    });
  });
});
