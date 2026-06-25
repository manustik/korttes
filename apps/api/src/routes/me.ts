import { bookings, getDb, salons, services, stylists } from '@korttes/db';
import { desc, eq, inArray } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { ensureCustomer } from '../lib/customer.js';
import { formatWhen, sendPush } from '../lib/push.js';
import { type AuthVariables, requireAuth } from '../middleware/auth.js';

/** Customer-facing account routes. Any authenticated user is a customer here. */
export const meRoutes = new Hono<{ Variables: AuthVariables }>()
  .use('*', requireAuth)
  .get('/', async (c) => {
    const customer = await ensureCustomer(c.get('authUserId'), { email: c.get('authEmail') });
    return c.json({
      customer: {
        id: customer.id,
        name: customer.name,
        email: customer.email,
        phone: customer.phone,
      },
    });
  })
  .get('/bookings', async (c) => {
    const db = getDb();
    const customer = await ensureCustomer(c.get('authUserId'), { email: c.get('authEmail') });

    const rows = await db.query.bookings.findMany({
      where: eq(bookings.customerId, customer.id),
      orderBy: [desc(bookings.startsAt)],
    });
    if (rows.length === 0) return c.json({ bookings: [] });

    // Batch-hydrate the related salon / service / stylist for the listing.
    const salonIds = [...new Set(rows.map((r) => r.salonId))];
    const serviceIds = [...new Set(rows.map((r) => r.serviceId))];
    const stylistIds = [...new Set(rows.map((r) => r.stylistId))];
    const [salonRows, serviceRows, stylistRows] = await Promise.all([
      db.query.salons.findMany({ where: inArray(salons.id, salonIds) }),
      db.query.services.findMany({ where: inArray(services.id, serviceIds) }),
      db.query.stylists.findMany({ where: inArray(stylists.id, stylistIds) }),
    ]);
    const salonById = new Map(salonRows.map((s) => [s.id, s]));
    const serviceById = new Map(serviceRows.map((s) => [s.id, s]));
    const stylistById = new Map(stylistRows.map((s) => [s.id, s]));

    return c.json({
      bookings: rows.map((r) => {
        const salon = salonById.get(r.salonId);
        const service = serviceById.get(r.serviceId);
        const stylist = stylistById.get(r.stylistId);
        return {
          id: r.id,
          startsAt: r.startsAt,
          endsAt: r.endsAt,
          status: r.status,
          cancelToken: r.cancelToken,
          salon: salon
            ? {
                name: salon.name,
                slug: salon.slug,
                address: salon.address,
                timezone: salon.timezone,
              }
            : null,
          service: service
            ? {
                name: service.name,
                durationMinutes: service.durationMinutes,
                priceCents: service.priceCents,
              }
            : null,
          stylist: stylist ? { name: stylist.name } : null,
        };
      }),
    });
  })
  .post('/bookings/:id/cancel', async (c) => {
    const db = getDb();
    const customer = await ensureCustomer(c.get('authUserId'), { email: c.get('authEmail') });
    const row = await db.query.bookings.findFirst({
      where: eq(bookings.id, c.req.param('id')),
    });
    if (!row || row.customerId !== customer.id) {
      throw new HTTPException(404, { message: 'Booking not found' });
    }
    if (row.status === 'cancelled') return c.json({ status: 'cancelled' });
    if (row.startsAt.getTime() < Date.now()) {
      throw new HTTPException(400, { message: 'Booking already started' });
    }
    await db.update(bookings).set({ status: 'cancelled' }).where(eq(bookings.id, row.id));

    // Notify the salon owner that the customer cancelled.
    void (async () => {
      const salon = await db.query.salons.findFirst({ where: eq(salons.id, row.salonId) });
      if (salon) {
        await sendPush(salon.authUserId, {
          title: 'Reserva cancelada',
          body: `${customer.name ?? 'Un cliente'}\n${formatWhen(row.startsAt, salon.timezone)} · cancelada`,
          url: '/panel',
        });
      }
    })().catch((err) => console.error('[push] customer cancel', err));

    return c.json({ status: 'cancelled' });
  });
