import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { HTTPException } from 'hono/http-exception';
import { logger } from 'hono/logger';
import { secureHeaders } from 'hono/secure-headers';
import { planDatabaseError } from './lib/plans.js';
import { startReminderLoop } from './lib/reminders.js';
import { rateLimit } from './middleware/rate-limit.js';
import { accountRoutes } from './routes/account.js';
import { adminRoutes } from './routes/admin.js';
import { adminAnalyticsRoutes } from './routes/admin-analytics.js';
import { adminCrmRoutes } from './routes/admin-crm.js';
import { adminOperationsRoutes } from './routes/admin-operations.js';
import { adminTeamRoutes } from './routes/admin-team.js';
import { billingRoutes, stripeWebhookRoutes } from './routes/billing.js';
import { healthRoutes } from './routes/health.js';
import { meRoutes } from './routes/me.js';
import { publicRoutes } from './routes/public.js';
import { pushRoutes } from './routes/push.js';
import { superadminRoutes } from './routes/superadmin.js';
import { workerRoutes } from './routes/worker.js';

const app = new Hono().basePath('/api/v1');
const LEGACY_API_HOST = 'api.korttes.manustik.com';
const PRIMARY_API_ORIGIN = 'https://api.korttes.com';

// Allowed browser origins in production (comma-separated). When unset (local
// dev) we reflect whatever origin calls us; in production set CORS_ORIGINS to
// the web domain(s) so only the real frontend can call the API with cookies.
const corsOrigins = (process.env.CORS_ORIGINS ?? '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use('*', logger());
app.use('*', secureHeaders());
app.use('*', async (c, next) => {
  const url = new URL(c.req.url);
  if (url.hostname === LEGACY_API_HOST) {
    return c.redirect(`${PRIMARY_API_ORIGIN}${url.pathname}${url.search}`, 308);
  }
  await next();
});
app.use(
  '*',
  cors({
    origin: (origin) => {
      if (corsOrigins.length === 0) return origin ?? '*';
      return origin && corsOrigins.includes(origin) ? origin : corsOrigins[0];
    },
    credentials: true,
  }),
);

app.use(
  '/public/bookings',
  // Authenticated users are additionally limited per account and salon in the
  // route. Keep the shared IP ceiling high enough for carrier NAT and salon Wi-Fi.
  rateLimit({ name: 'create-booking', limit: 60, windowMs: 10 * 60 * 1000 }),
);
app.use(
  '/public/waitlist',
  rateLimit({ name: 'join-waitlist', limit: 20, windowMs: 10 * 60 * 1000 }),
);
app.use(
  '/billing/checkout',
  rateLimit({ name: 'stripe-checkout', limit: 6, windowMs: 10 * 60 * 1000 }),
);

app.onError((err, c) => {
  const planError = planDatabaseError(err);
  if (planError) return planError.getResponse();
  if (err instanceof HTTPException) {
    return err.getResponse();
  }
  console.error(err);
  return c.json({ error: 'internal_error' }, 500);
});

app.route('/health', healthRoutes);
app.route('/account', accountRoutes);
app.route('/public', publicRoutes);
app.route('/me', meRoutes);
app.route('/push', pushRoutes);
app.route('/worker', workerRoutes);
app.route('/admin', adminRoutes);
app.route('/admin', adminCrmRoutes);
app.route('/admin', adminAnalyticsRoutes);
app.route('/admin', adminTeamRoutes);
app.route('/admin', adminOperationsRoutes);
app.route('/billing', billingRoutes);
app.route('/stripe', stripeWebhookRoutes);
app.route('/superadmin', superadminRoutes);

const port = Number(process.env.PORT ?? process.env.API_PORT ?? 4000);

const entry = process.argv[1] ? fileURLToPath(import.meta.url) === process.argv[1] : false;
if (entry) {
  serve({ fetch: app.fetch, port, hostname: '0.0.0.0' });
  console.log(`[korttes-api] listening on :${port}/api/v1`);
  startReminderLoop();
}

export { app };
export type AppType = typeof app;
