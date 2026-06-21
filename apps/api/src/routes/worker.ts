import { zValidator } from '@hono/zod-validator';
import { bookings, getDb, salons, services, stylists, workers } from '@korttes/db';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { ensureWorker } from '../lib/worker.js';
import { type AuthVariables, requireAuth } from '../middleware/auth.js';

/** Worker (barber) account routes — the third role. Any authed user is a worker here. */
export const workerRoutes = new Hono<{ Variables: AuthVariables }>()
  .use('*', requireAuth)
  .get('/me', async (c) => {
    const db = getDb();
    const worker = await ensureWorker(c.get('authUserId'), { name: null });
    const teams = await db
      .select({
        stylistId: stylists.id,
        salonName: salons.name,
        salonSlug: salons.slug,
        isActive: stylists.isActive,
      })
      .from(stylists)
      .innerJoin(salons, eq(stylists.salonId, salons.id))
      .where(eq(stylists.workerId, worker.id));
    return c.json({
      worker: { id: worker.id, uid: worker.uid, name: worker.name, photoUrl: worker.photoUrl },
      salons: teams,
    });
  })
  .patch(
    '/me',
    zValidator('json', z.object({ name: z.string().max(80).optional() })),
    async (c) => {
      const db = getDb();
      const worker = await ensureWorker(c.get('authUserId'));
      const [updated] = await db
        .update(workers)
        .set(c.req.valid('json'))
        .where(eq(workers.id, worker.id))
        .returning();
      return c.json({ worker: updated });
    },
  )
  .get('/bookings', async (c) => {
    const db = getDb();
    const worker = await ensureWorker(c.get('authUserId'));
    const myStylists = await db
      .select({ id: stylists.id })
      .from(stylists)
      .where(eq(stylists.workerId, worker.id));
    const ids = myStylists.map((s) => s.id);
    if (ids.length === 0) return c.json({ bookings: [] });

    const rows = await db
      .select({
        id: bookings.id,
        startsAt: bookings.startsAt,
        endsAt: bookings.endsAt,
        status: bookings.status,
        customerName: bookings.customerName,
        salonName: salons.name,
        salonTimezone: salons.timezone,
        serviceName: services.name,
      })
      .from(bookings)
      .innerJoin(salons, eq(bookings.salonId, salons.id))
      .innerJoin(services, eq(bookings.serviceId, services.id))
      .where(inArray(bookings.stylistId, ids))
      .orderBy(desc(bookings.startsAt));
    return c.json({ bookings: rows });
  })
  .post('/join', zValidator('json', z.object({ code: z.string().min(1) })), async (c) => {
    const db = getDb();
    const worker = await ensureWorker(c.get('authUserId'));
    const salon = await db.query.salons.findFirst({
      where: eq(salons.workerInviteCode, c.req.valid('json').code),
    });
    if (!salon) throw new HTTPException(404, { message: 'invite_not_found' });

    const already = await db.query.stylists.findFirst({
      where: and(eq(stylists.salonId, salon.id), eq(stylists.workerId, worker.id)),
    });
    if (!already) {
      await db
        .insert(stylists)
        .values({ salonId: salon.id, name: worker.name ?? 'Barber', workerId: worker.id });
    }
    return c.json({ ok: true, salonName: salon.name });
  });
