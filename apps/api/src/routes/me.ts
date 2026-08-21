import { zValidator } from '@hono/zod-validator';
import { bookings, getDb, reviews, salons, services, stylists } from '@korttes/db';
import { and, desc, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { pgErrorCode } from '../lib/booking.js';
import { ensureCustomer } from '../lib/customer.js';
import { loyaltyStatus } from '../lib/loyalty.js';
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
    const reviewedRows = await db
      .select({ bookingId: reviews.bookingId })
      .from(reviews)
      .where(eq(reviews.customerId, customer.id));
    const reviewed = new Set(reviewedRows.map((r) => r.bookingId));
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
          reviewed: reviewed.has(r.id),
          salon: salon
            ? {
                name: salon.name,
                slug: salon.slug,
                address: salon.address,
                timezone: salon.timezone,
                googleReviewUrl: salon.googleReviewUrl,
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
  .post(
    '/reviews',
    zValidator(
      'json',
      z.object({
        bookingId: z.string().uuid(),
        rating: z.number().int().min(1).max(5),
        comment: z.string().trim().max(500).optional().nullable(),
      }),
    ),
    async (c) => {
      const db = getDb();
      const customer = await ensureCustomer(c.get('authUserId'), { email: c.get('authEmail') });
      const body = c.req.valid('json');
      const booking = await db.query.bookings.findFirst({ where: eq(bookings.id, body.bookingId) });
      if (!booking || booking.customerId !== customer.id) {
        throw new HTTPException(404, { message: 'Booking not found' });
      }
      if (!(booking.status === 'confirmed' && booking.startsAt.getTime() < Date.now())) {
        throw new HTTPException(400, { message: 'not_completed' });
      }
      try {
        await db.insert(reviews).values({
          salonId: booking.salonId,
          customerId: customer.id,
          bookingId: booking.id,
          rating: body.rating,
          comment: body.comment?.trim() || null,
        });
      } catch (err) {
        if (pgErrorCode(err) === '23505') throw new HTTPException(409, { message: 'already' });
        throw err;
      }
      return c.json({ ok: true });
    },
  )
  .get('/rebook', async (c) => {
    const db = getDb();
    const customer = await ensureCustomer(c.get('authUserId'), { email: c.get('authEmail') });
    const now = new Date();
    const lastVisits = await db
      .select({ salonId: bookings.salonId, lastVisit: sql<string>`max(${bookings.startsAt})` })
      .from(bookings)
      .where(
        and(
          eq(bookings.customerId, customer.id),
          eq(bookings.status, 'confirmed'),
          lt(bookings.startsAt, now),
        ),
      )
      .groupBy(bookings.salonId);
    if (lastVisits.length === 0) return c.json({ rebook: [] });

    const future = await db
      .selectDistinct({ salonId: bookings.salonId })
      .from(bookings)
      .where(
        and(
          eq(bookings.customerId, customer.id),
          eq(bookings.status, 'confirmed'),
          gte(bookings.startsAt, now),
        ),
      );
    const futureSet = new Set(future.map((f) => f.salonId));
    const salonRows = await db.query.salons.findMany({
      where: inArray(
        salons.id,
        lastVisits.map((v) => v.salonId),
      ),
    });
    const byId = new Map(salonRows.map((s) => [s.id, s]));

    const rebook = [];
    for (const v of lastVisits) {
      const salon = byId.get(v.salonId);
      if (!salon?.rebookIntervalWeeks || futureSet.has(v.salonId)) continue;
      const cutoff = new Date(Date.now() - salon.rebookIntervalWeeks * 7 * 86400000);
      if (new Date(v.lastVisit) >= cutoff) continue;
      const weeksAgo = Math.floor((Date.now() - new Date(v.lastVisit).getTime()) / (7 * 86400000));
      rebook.push({ salonName: salon.name, salonSlug: salon.slug, weeksAgo });
    }
    return c.json({ rebook });
  })
  .get('/loyalty', async (c) => {
    const db = getDb();
    const customer = await ensureCustomer(c.get('authUserId'), { email: c.get('authEmail') });
    // Salons where this customer has booked and loyalty is enabled.
    const salonRows = await db
      .selectDistinct({
        id: salons.id,
        name: salons.name,
        slug: salons.slug,
        threshold: salons.loyaltyThreshold,
        reward: salons.loyaltyReward,
      })
      .from(bookings)
      .innerJoin(salons, eq(bookings.salonId, salons.id))
      .where(and(eq(bookings.customerId, customer.id), eq(salons.loyaltyEnabled, true)));

    const loyalty = [];
    for (const s of salonRows) {
      if (!s.threshold) continue;
      const status = await loyaltyStatus(s.id, customer.id, s.threshold);
      if (status.visits === 0) continue;
      loyalty.push({
        salonName: s.name,
        salonSlug: s.slug,
        threshold: s.threshold,
        reward: s.reward,
        visits: status.visits,
        redeemed: status.redeemed,
        rewardsAvailable: status.rewardsAvailable,
      });
    }
    return c.json({ loyalty });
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
    await db
      .update(bookings)
      .set({
        status: 'cancelled',
        reminderStatus: 'cancelled',
        reminderClaimedAt: null,
        reminderNextAttemptAt: null,
      })
      .where(eq(bookings.id, row.id));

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
