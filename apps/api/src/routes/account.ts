import { zValidator } from '@hono/zod-validator';
import { bookings, customers, getDb, pushSubscriptions, salons, workers } from '@korttes/db';
import { and, eq, gte } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { formatWhen, sendPush } from '../lib/push.js';
import { getStripe } from '../lib/stripe.js';
import { getSupabaseAdmin } from '../lib/supabase.js';
import { notifyWaitlistForFreedBooking } from '../lib/waitlist.js';
import { type AuthVariables, requireAuth } from '../middleware/auth.js';

const app = new Hono<{ Variables: AuthVariables }>();

app.use('*', requireAuth);

app.get('/', async (c) => {
  const db = getDb();
  const authUserId = c.get('authUserId');
  const [salon, customer, worker] = await Promise.all([
    db.query.salons.findFirst({ where: eq(salons.authUserId, authUserId) }),
    db.query.customers.findFirst({ where: eq(customers.authUserId, authUserId) }),
    db.query.workers.findFirst({ where: eq(workers.authUserId, authUserId) }),
  ]);

  return c.json({
    email: c.get('authEmail'),
    roles: {
      salon: Boolean(salon),
      customer: Boolean(customer),
      worker: Boolean(worker),
    },
    hasSubscription: Boolean(salon?.stripeSubscriptionId),
  });
});

async function removeSalonLogos(salonId: string): Promise<void> {
  const bucket = getSupabaseAdmin().storage.from('salon-logos');
  const paths: string[] = [];
  let offset = 0;

  while (true) {
    const { data, error } = await bucket.list(salonId, { limit: 100, offset });
    if (error) throw error;
    const files = (data ?? [])
      .filter((entry) => entry.id)
      .map((entry) => `${salonId}/${entry.name}`);
    paths.push(...files);
    if ((data?.length ?? 0) < 100) break;
    offset += 100;
  }

  if (paths.length > 0) {
    const { error } = await bucket.remove(paths);
    if (error) throw error;
  }
}

app.delete(
  '/',
  zValidator('json', z.object({ confirmation: z.string().trim().email() })),
  async (c) => {
    const authUserId = c.get('authUserId');
    const email = c.get('authEmail');
    if (!email || c.req.valid('json').confirmation.toLowerCase() !== email.toLowerCase()) {
      throw new HTTPException(400, { message: 'confirmation_mismatch' });
    }

    const db = getDb();
    const [salon, customer] = await Promise.all([
      db.query.salons.findFirst({ where: eq(salons.authUserId, authUserId) }),
      db.query.customers.findFirst({ where: eq(customers.authUserId, authUserId) }),
    ]);

    const futureBookings = customer
      ? await db
          .select({
            id: bookings.id,
            startsAt: bookings.startsAt,
            salonId: bookings.salonId,
            serviceId: bookings.serviceId,
            stylistId: bookings.stylistId,
            customerId: bookings.customerId,
            salonOwnerId: salons.authUserId,
            salonTimezone: salons.timezone,
            customerName: bookings.customerName,
          })
          .from(bookings)
          .innerJoin(salons, eq(bookings.salonId, salons.id))
          .where(
            and(
              eq(bookings.customerId, customer.id),
              eq(bookings.status, 'confirmed'),
              gte(bookings.startsAt, new Date()),
            ),
          )
      : [];

    // Stripe retains the legally required invoice records, while deleting the
    // Customer cancels any active subscription and removes reusable payment data.
    if (salon?.stripeCustomerId || salon?.stripeSubscriptionId) {
      const stripe = getStripe();
      if (!stripe) throw new HTTPException(503, { message: 'billing_not_configured' });
      if (salon.stripeCustomerId) {
        const stripeCustomer = await stripe.customers.retrieve(salon.stripeCustomerId);
        if (!stripeCustomer.deleted) await stripe.customers.del(salon.stripeCustomerId);
      } else if (salon.stripeSubscriptionId) {
        await stripe.subscriptions.cancel(salon.stripeSubscriptionId);
      }
    }

    if (salon) {
      await removeSalonLogos(salon.id).catch((error) => {
        console.error('[account] logo cleanup failed', error);
      });
    }

    await db.transaction(async (tx) => {
      if (customer) {
        await tx
          .update(bookings)
          .set({
            customerName: 'Cuenta eliminada',
            customerPhone: '—',
            customerEmail: null,
          })
          .where(eq(bookings.customerId, customer.id));
        await tx
          .update(bookings)
          .set({
            status: 'cancelled',
            cancelledBy: 'system',
            cancellationReason: 'Cuenta eliminada',
            cancelledAt: new Date(),
            reminderStatus: 'cancelled',
            reminderClaimedAt: null,
            reminderNextAttemptAt: null,
          })
          .where(
            and(
              eq(bookings.customerId, customer.id),
              eq(bookings.status, 'confirmed'),
              gte(bookings.startsAt, new Date()),
            ),
          );
        await tx.delete(customers).where(eq(customers.id, customer.id));
      }

      await tx.delete(workers).where(eq(workers.authUserId, authUserId));
      await tx.delete(pushSubscriptions).where(eq(pushSubscriptions.authUserId, authUserId));
      await tx.delete(salons).where(eq(salons.authUserId, authUserId));
    });

    const { error: authError } = await getSupabaseAdmin().auth.admin.deleteUser(authUserId);
    if (authError) throw new HTTPException(500, { message: 'auth_delete_failed' });

    for (const booking of futureBookings) {
      if (booking.salonId === salon?.id) continue;
      void notifyWaitlistForFreedBooking(booking).catch((error) =>
        console.error('[waitlist] account deletion', error),
      );
      void sendPush(booking.salonOwnerId, {
        title: 'Reserva cancelada',
        body: `${booking.customerName}\n${formatWhen(booking.startsAt, booking.salonTimezone)} · cuenta eliminada`,
        url: '/panel',
      }).catch((error) => console.error('[push] account deletion', error));
    }

    return c.json({ deleted: true });
  },
);

export const accountRoutes = app;
