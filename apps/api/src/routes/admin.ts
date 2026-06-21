import { zValidator } from '@hono/zod-validator';
import { bookings, getDb, openingHours, salons, services, stylists } from '@korttes/db';
import {
  dateSchema,
  localToUtcIso,
  MINUTES_IN_DAY,
  salonSchema,
  salonUpdateSchema,
  serviceSchema,
  stylistSchema,
  weeklyHoursSchema,
} from '@korttes/shared';
import { and, asc, eq, gte, lt } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { pgErrorCode } from '../lib/booking.js';
import { requireAuth, requireSalon, type SalonVariables } from '../middleware/auth.js';

function isUniqueViolation(err: unknown): boolean {
  return pgErrorCode(err) === '23505';
}

const app = new Hono<{ Variables: SalonVariables }>();

app.use('*', requireAuth);

app.get('/me', (c) => {
  return c.json({ salon: c.get('salon') });
});

app.post('/salon', zValidator('json', salonSchema), async (c) => {
  if (c.get('salon')) throw new HTTPException(409, { message: 'Salon already exists' });
  const db = getDb();
  try {
    const [salon] = await db
      .insert(salons)
      .values({ ...c.req.valid('json'), authUserId: c.get('authUserId') })
      .returning();
    return c.json({ salon }, 201);
  } catch (err) {
    if (isUniqueViolation(err)) throw new HTTPException(409, { message: 'slug_taken' });
    throw err;
  }
});

// Everything below requires a provisioned salon.
app.use('*', requireSalon);

app.patch('/salon', zValidator('json', salonUpdateSchema), async (c) => {
  const db = getDb();
  try {
    const [salon] = await db
      .update(salons)
      .set(c.req.valid('json'))
      .where(eq(salons.id, c.get('salon').id))
      .returning();
    return c.json({ salon });
  } catch (err) {
    if (isUniqueViolation(err)) throw new HTTPException(409, { message: 'slug_taken' });
    throw err;
  }
});

app.get('/opening-hours', async (c) => {
  const db = getDb();
  const hours = await db.query.openingHours.findMany({
    where: eq(openingHours.salonId, c.get('salon').id),
    orderBy: [asc(openingHours.weekday)],
  });
  return c.json({ openingHours: hours });
});

app.put('/opening-hours', zValidator('json', weeklyHoursSchema), async (c) => {
  const db = getDb();
  const salonId = c.get('salon').id;
  const days = c.req.valid('json');
  const replaced = await db.transaction(async (tx) => {
    await tx.delete(openingHours).where(eq(openingHours.salonId, salonId));
    if (days.length === 0) return [];
    return tx
      .insert(openingHours)
      .values(days.map((d) => ({ ...d, salonId })))
      .returning();
  });
  return c.json({ openingHours: replaced });
});

app.get('/stylists', async (c) => {
  const db = getDb();
  const rows = await db.query.stylists.findMany({
    where: eq(stylists.salonId, c.get('salon').id),
    orderBy: [asc(stylists.sortOrder), asc(stylists.createdAt)],
  });
  return c.json({ stylists: rows });
});

app.post('/stylists', zValidator('json', stylistSchema), async (c) => {
  const db = getDb();
  const [row] = await db
    .insert(stylists)
    .values({ ...c.req.valid('json'), salonId: c.get('salon').id })
    .returning();
  return c.json({ stylist: row }, 201);
});

app.patch('/stylists/:id', zValidator('json', stylistSchema.partial()), async (c) => {
  const db = getDb();
  const [row] = await db
    .update(stylists)
    .set(c.req.valid('json'))
    .where(and(eq(stylists.id, c.req.param('id')), eq(stylists.salonId, c.get('salon').id)))
    .returning();
  if (!row) throw new HTTPException(404, { message: 'Stylist not found' });
  return c.json({ stylist: row });
});

app.delete('/stylists/:id', async (c) => {
  const db = getDb();
  const id = c.req.param('id');
  const salonId = c.get('salon').id;
  const existing = await db.query.stylists.findFirst({
    where: and(eq(stylists.id, id), eq(stylists.salonId, salonId)),
  });
  if (!existing) throw new HTTPException(404, { message: 'Stylist not found' });

  const hasBookings = await db.query.bookings.findFirst({ where: eq(bookings.stylistId, id) });
  if (hasBookings) {
    await db.update(stylists).set({ isActive: false }).where(eq(stylists.id, id));
    return c.json({ deleted: false, deactivated: true });
  }
  await db.delete(stylists).where(eq(stylists.id, id));
  return c.json({ deleted: true, deactivated: false });
});

app.get('/services', async (c) => {
  const db = getDb();
  const rows = await db.query.services.findMany({
    where: eq(services.salonId, c.get('salon').id),
    orderBy: [asc(services.sortOrder), asc(services.createdAt)],
  });
  return c.json({ services: rows });
});

app.post('/services', zValidator('json', serviceSchema), async (c) => {
  const db = getDb();
  const [row] = await db
    .insert(services)
    .values({ ...c.req.valid('json'), salonId: c.get('salon').id })
    .returning();
  return c.json({ service: row }, 201);
});

app.patch('/services/:id', zValidator('json', serviceSchema.partial()), async (c) => {
  const db = getDb();
  const [row] = await db
    .update(services)
    .set(c.req.valid('json'))
    .where(and(eq(services.id, c.req.param('id')), eq(services.salonId, c.get('salon').id)))
    .returning();
  if (!row) throw new HTTPException(404, { message: 'Service not found' });
  return c.json({ service: row });
});

app.delete('/services/:id', async (c) => {
  const db = getDb();
  const id = c.req.param('id');
  const salonId = c.get('salon').id;
  const existing = await db.query.services.findFirst({
    where: and(eq(services.id, id), eq(services.salonId, salonId)),
  });
  if (!existing) throw new HTTPException(404, { message: 'Service not found' });

  const hasBookings = await db.query.bookings.findFirst({ where: eq(bookings.serviceId, id) });
  if (hasBookings) {
    await db.update(services).set({ isActive: false }).where(eq(services.id, id));
    return c.json({ deleted: false, deactivated: true });
  }
  await db.delete(services).where(eq(services.id, id));
  return c.json({ deleted: true, deactivated: false });
});

app.get('/bookings', zValidator('query', z.object({ date: dateSchema })), async (c) => {
  const db = getDb();
  const salon = c.get('salon');
  const { date } = c.req.valid('query');
  const from = new Date(localToUtcIso(date, 0, salon.timezone));
  const to = new Date(localToUtcIso(date, MINUTES_IN_DAY, salon.timezone));

  const rows = await db
    .select({
      id: bookings.id,
      startsAt: bookings.startsAt,
      endsAt: bookings.endsAt,
      status: bookings.status,
      customerName: bookings.customerName,
      customerPhone: bookings.customerPhone,
      stylistId: bookings.stylistId,
      stylistName: stylists.name,
      serviceName: services.name,
      priceCents: services.priceCents,
    })
    .from(bookings)
    .innerJoin(stylists, eq(bookings.stylistId, stylists.id))
    .innerJoin(services, eq(bookings.serviceId, services.id))
    .where(
      and(eq(bookings.salonId, salon.id), gte(bookings.startsAt, from), lt(bookings.startsAt, to)),
    )
    .orderBy(asc(bookings.startsAt));

  return c.json({ date, bookings: rows });
});

app.post('/bookings/:id/cancel', async (c) => {
  const db = getDb();
  const [row] = await db
    .update(bookings)
    .set({ status: 'cancelled' })
    .where(and(eq(bookings.id, c.req.param('id')), eq(bookings.salonId, c.get('salon').id)))
    .returning();
  if (!row) throw new HTTPException(404, { message: 'Booking not found' });
  return c.json({ booking: row });
});

// Mark/unmark a booking as a no-show (the customer didn't turn up). Only past,
// non-cancelled bookings can be flagged; unflagging restores 'confirmed'.
app.post(
  '/bookings/:id/no-show',
  zValidator('json', z.object({ value: z.boolean() })),
  async (c) => {
    const db = getDb();
    const salonId = c.get('salon').id;
    const { value } = c.req.valid('json');
    const existing = await db.query.bookings.findFirst({
      where: and(eq(bookings.id, c.req.param('id')), eq(bookings.salonId, salonId)),
    });
    if (!existing) throw new HTTPException(404, { message: 'Booking not found' });
    if (existing.status === 'cancelled') {
      throw new HTTPException(400, { message: 'Booking is cancelled' });
    }
    if (value && existing.startsAt.getTime() > Date.now()) {
      throw new HTTPException(400, { message: 'Booking has not started yet' });
    }
    const [row] = await db
      .update(bookings)
      .set({ status: value ? 'no_show' : 'confirmed' })
      .where(eq(bookings.id, existing.id))
      .returning();
    return c.json({ booking: row });
  },
);

export const adminRoutes = app;
