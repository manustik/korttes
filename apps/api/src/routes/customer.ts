import { zValidator } from '@hono/zod-validator';
import { bookings, type Customer, customers, getDb, salons, services, stylists } from '@korttes/db';
import { desc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { getSupabaseAdmin } from '../lib/supabase.js';

type CustomerVariables = {
  customer: Customer;
};

/**
 * Validates the Bearer token and finds-or-creates the customer profile for
 * that auth user. Salon owners are not excluded on purpose — an owner can
 * also book appointments elsewhere as a client.
 */
const requireCustomer = createMiddleware<{ Variables: CustomerVariables }>(async (c, next) => {
  const header = c.req.header('authorization');
  if (!header?.startsWith('Bearer ')) {
    throw new HTTPException(401, { message: 'Missing Bearer token' });
  }
  const token = header.slice('Bearer '.length).trim();
  const { data, error } = await getSupabaseAdmin().auth.getUser(token);
  if (error || !data.user) {
    throw new HTTPException(401, { message: 'Invalid token' });
  }

  const db = getDb();
  let customer = await db.query.customers.findFirst({
    where: eq(customers.authUserId, data.user.id),
  });
  if (!customer) {
    const meta = data.user.user_metadata as Record<string, unknown>;
    [customer] = await db
      .insert(customers)
      .values({
        authUserId: data.user.id,
        name: typeof meta.full_name === 'string' ? meta.full_name : null,
        email: data.user.email ?? null,
      })
      .returning();
  }
  if (!customer) throw new HTTPException(500, { message: 'Could not provision customer' });

  c.set('customer', customer);
  await next();
});

const app = new Hono<{ Variables: CustomerVariables }>();

app.use('*', requireCustomer);

app.get('/me', (c) => c.json({ customer: c.get('customer') }));

/**
 * Links a guest booking to the logged-in customer. Possession of the
 * cancelToken proves ownership of the booking. Idempotent; also backfills
 * the customer profile (name/phone) from the booking on first claim.
 */
app.post('/claim', zValidator('json', z.object({ cancelToken: z.string().min(10) })), async (c) => {
  const db = getDb();
  const customer = c.get('customer');
  const { cancelToken } = c.req.valid('json');

  const booking = await db.query.bookings.findFirst({
    where: eq(bookings.cancelToken, cancelToken),
  });
  if (!booking) throw new HTTPException(404, { message: 'Booking not found' });
  if (booking.customerId && booking.customerId !== customer.id) {
    throw new HTTPException(409, { message: 'Booking already linked' });
  }

  if (!booking.customerId) {
    await db.update(bookings).set({ customerId: customer.id }).where(eq(bookings.id, booking.id));
  }
  if (!customer.phone || !customer.name) {
    await db
      .update(customers)
      .set({
        name: customer.name ?? booking.customerName,
        phone: customer.phone ?? booking.customerPhone,
      })
      .where(eq(customers.id, customer.id));
  }
  return c.json({ claimed: true });
});

app.get('/bookings', async (c) => {
  const db = getDb();
  const rows = await db
    .select({
      id: bookings.id,
      startsAt: bookings.startsAt,
      endsAt: bookings.endsAt,
      status: bookings.status,
      cancelToken: bookings.cancelToken,
      salonName: salons.name,
      salonSlug: salons.slug,
      serviceName: services.name,
      stylistName: stylists.name,
      priceCents: services.priceCents,
    })
    .from(bookings)
    .innerJoin(salons, eq(bookings.salonId, salons.id))
    .innerJoin(services, eq(bookings.serviceId, services.id))
    .innerJoin(stylists, eq(bookings.stylistId, stylists.id))
    .where(eq(bookings.customerId, c.get('customer').id))
    .orderBy(desc(bookings.startsAt))
    .limit(100);
  return c.json({ bookings: rows });
});

export const customerRoutes = app;
