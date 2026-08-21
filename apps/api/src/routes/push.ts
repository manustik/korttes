import { zValidator } from '@hono/zod-validator';
import { getDb, pushSubscriptions } from '@korttes/db';
import { and, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { type AuthVariables, requireAuth } from '../middleware/auth.js';

const app = new Hono<{ Variables: AuthVariables }>();
app.use('*', requireAuth);

const subscriptionSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({ p256dh: z.string().min(1), auth: z.string().min(1) }),
});

// Save (or refresh) a Web Push subscription for the authenticated user.
app.post('/subscribe', zValidator('json', subscriptionSchema), async (c) => {
  const db = getDb();
  const { endpoint, keys } = c.req.valid('json');
  const authUserId = c.get('authUserId');
  const userAgent = c.req.header('user-agent') ?? null;
  await db
    .insert(pushSubscriptions)
    .values({ authUserId, endpoint, p256dh: keys.p256dh, auth: keys.auth, userAgent })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: { authUserId, p256dh: keys.p256dh, auth: keys.auth, userAgent },
    });
  return c.json({ ok: true });
});

app.post('/unsubscribe', zValidator('json', z.object({ endpoint: z.string() })), async (c) => {
  const db = getDb();
  await db
    .delete(pushSubscriptions)
    .where(
      and(
        eq(pushSubscriptions.endpoint, c.req.valid('json').endpoint),
        eq(pushSubscriptions.authUserId, c.get('authUserId')),
      ),
    );
  return c.json({ ok: true });
});

export const pushRoutes = app;
