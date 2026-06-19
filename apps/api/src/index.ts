import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { HTTPException } from 'hono/http-exception';
import { logger } from 'hono/logger';
import { startBillingLoop } from './lib/billing.js';
import { startReminderLoop } from './lib/reminders.js';
import { adminRoutes } from './routes/admin.js';
import { billingRoutes, redsysNotificationRoutes } from './routes/billing.js';
import { customerRoutes } from './routes/customer.js';
import { healthRoutes } from './routes/health.js';
import { publicRoutes } from './routes/public.js';

const app = new Hono().basePath('/api/v1');

app.use('*', logger());
app.use(
  '*',
  cors({
    origin: (origin) => origin ?? '*',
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
app.route('/admin', adminRoutes);
app.route('/customer', customerRoutes);
app.route('/billing', billingRoutes);
app.route('/redsys', redsysNotificationRoutes);

const port = Number(process.env.PORT ?? process.env.API_PORT ?? 4000);

const entry = process.argv[1] ? fileURLToPath(import.meta.url) === process.argv[1] : false;
if (entry) {
  serve({ fetch: app.fetch, port, hostname: '0.0.0.0' });
  console.log(`[korttes-api] listening on :${port}/api/v1`);
  startReminderLoop();
  startBillingLoop();
}

export { app };
export type AppType = typeof app;
