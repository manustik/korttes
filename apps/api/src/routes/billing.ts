import { getDb, payments, salons } from '@korttes/db';
import { env } from '@korttes/shared/env';
import { desc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { addMonth } from '../lib/billing.js';
import {
  createSubscriptionRedirect,
  isBillingEnabled,
  newOrderId,
  processNotification,
} from '../lib/redsys.js';
import { requireAuth, requireSalon, type SalonVariables } from '../middleware/auth.js';

const app = new Hono<{ Variables: SalonVariables }>();

app.use('*', requireAuth, requireSalon);

/** Subscription status for the panel billing page. */
app.get('/', (c) => {
  const salon = c.get('salon');
  return c.json({
    enabled: isBillingEnabled(),
    priceCents: env.SUBSCRIPTION_PRICE_CENTS,
    status: salon.subscriptionStatus,
    currentPeriodEnd: salon.currentPeriodEnd,
    card:
      salon.cardLast4 || salon.cardBrand
        ? { brand: salon.cardBrand, last4: salon.cardLast4 }
        : null,
  });
});

/**
 * Starts a subscription. With Redsys configured, returns the redirect form for
 * the hosted payment page. Without it (dev / mockup), activates the
 * subscription directly so the gate can be tested end-to-end — this branch
 * never runs in production, where Redsys credentials are always set.
 */
app.post('/checkout', async (c) => {
  const db = getDb();
  const salon = c.get('salon');

  if (env.BILLING_MOCK === 'true' || !isBillingEnabled()) {
    await db
      .update(salons)
      .set({
        subscriptionStatus: 'active',
        currentPeriodEnd: addMonth(new Date()),
        canceledAt: null,
      })
      .where(eq(salons.id, salon.id));
    return c.json({ mock: true });
  }

  const order = newOrderId();

  await db.insert(payments).values({
    salonId: salon.id,
    order,
    amountCents: env.SUBSCRIPTION_PRICE_CENTS,
    kind: 'initial',
  });

  const redirect = createSubscriptionRedirect({
    order,
    amountCents: env.SUBSCRIPTION_PRICE_CENTS,
    description: 'korttes subscripcio',
    notificationUrl: `${env.VITE_API_URL}/api/v1/redsys/notification`,
    okUrl: `${env.VITE_APP_URL}/panel/settings/billing?paid=1`,
    koUrl: `${env.VITE_APP_URL}/panel/settings/billing?paid=0`,
  });

  return c.json(redirect);
});

/** Cancels the subscription. Access stays until the paid period ends. */
app.post('/cancel', async (c) => {
  const db = getDb();
  const [updated] = await db
    .update(salons)
    .set({ subscriptionStatus: 'canceled', canceledAt: new Date() })
    .where(eq(salons.id, c.get('salon').id))
    .returning();
  return c.json({ status: updated?.subscriptionStatus });
});

app.get('/payments', async (c) => {
  const db = getDb();
  const rows = await db
    .select({
      id: payments.id,
      amountCents: payments.amountCents,
      status: payments.status,
      kind: payments.kind,
      createdAt: payments.createdAt,
    })
    .from(payments)
    .where(eq(payments.salonId, c.get('salon').id))
    .orderBy(desc(payments.createdAt))
    .limit(50);
  return c.json({ payments: rows });
});

export const billingRoutes = app;

/**
 * Public, signature-verified Redsys callback. This — not the browser return
 * URL — is the source of truth for activating a subscription.
 */
export const redsysNotificationRoutes = new Hono().post('/notification', async (c) => {
  // Redsys posts application/x-www-form-urlencoded with Ds_* fields.
  const form = await c.req.parseBody();
  let result: ReturnType<typeof processNotification>;
  try {
    result = processNotification(form);
  } catch (err) {
    console.error('[redsys] invalid notification', err);
    throw new HTTPException(400, { message: 'invalid_signature' });
  }

  const db = getDb();
  const payment = await db.query.payments.findFirst({
    where: eq(payments.order, result.order),
  });
  if (!payment) {
    console.error(`[redsys] notification for unknown order ${result.order}`);
    return c.json({ ok: true }); // ack anyway so Redsys stops retrying
  }

  await db
    .update(payments)
    .set({
      status: result.success ? 'paid' : 'failed',
      responseCode: result.responseCode,
      paidAt: result.success ? new Date() : null,
    })
    .where(eq(payments.order, result.order));

  if (result.success && payment.kind === 'initial') {
    // Activate subscription and store the card token for recurring charges.
    await db
      .update(salons)
      .set({
        subscriptionStatus: 'active',
        currentPeriodEnd: addMonth(new Date()),
        cardToken: result.token ?? null,
        cardCofTxnid: result.cofTxnid ?? null,
        cardBrand: result.cardBrand ?? null,
        cardLast4: result.cardLast4 ?? null,
        canceledAt: null,
      })
      .where(eq(salons.id, payment.salonId));
  }

  return c.json({ ok: true });
});
