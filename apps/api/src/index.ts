import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { HTTPException } from 'hono/http-exception';
import { logger } from 'hono/logger';
import { startBillingLoop } from './lib/billing.js';
import { adminRoutes } from './routes/admin.js';
import { billingRoutes, redsysNotificationRoutes } from './routes/billing.js';
import { healthRoutes } from './routes/health.js';
import { meRoutes } from './routes/me.js';
import { publicRoutes } from './routes/public.js';
import { pushRoutes } from './routes/push.js';
import { superadminRoutes } from './routes/superadmin.js';
import { workerRoutes } from './routes/worker.js';

const app = new Hono().basePath('/api/v1');

// Allowed browser origins in production (comma-separated). When unset (local
// dev) we reflect whatever origin calls us; in production set CORS_ORIGINS to
// the web domain(s) so only the real frontend can call the API with cookies.
const corsOrigins = (process.env.CORS_ORIGINS ?? '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use('*', logger());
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

app.onError((err, c) => {
  if (err instanceof HTTPException) {
    return err.getResponse();
  }
  console.error(err);
  return c.json({ error: 'internal_error' }, 500);
});

app.route('/health', healthRoutes);
app.route('/public', publicRoutes);
app.route('/me', meRoutes);
app.route('/push', pushRoutes);
app.route('/worker', workerRoutes);
app.route('/admin', adminRoutes);
app.route('/billing', billingRoutes);
app.route('/redsys', redsysNotificationRoutes);
app.route('/superadmin', superadminRoutes);

const port = Number(process.env.PORT ?? process.env.API_PORT ?? 4000);

const entry = process.argv[1] ? fileURLToPath(import.meta.url) === process.argv[1] : false;
if (entry) {
  serve({ fetch: app.fetch, port, hostname: '0.0.0.0' });
  console.log(`[korttes-api] listening on :${port}/api/v1`);
  startBillingLoop();
}

export { app };
export type AppType = typeof app;
