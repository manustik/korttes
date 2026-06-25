import { zValidator } from '@hono/zod-validator';
import { getDb, payments, salons } from '@korttes/db';
import { applyDiscount } from '@korttes/shared';
import { env } from '@korttes/shared/env';
import { desc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { addMonth } from '../lib/billing.js';
import { discountLabel, incrementRedemption, loadRedeemableDiscount } from '../lib/discounts.js';
import { creditReferral, referrerExists } from '../lib/referrals.js';
import {
  createSubscriptionRedirect,
  isBillingEnabled,
  newOrderId,
  processNotification,
} from '../lib/redsys.js';
import { requireAuth, requireSalon, type SalonVariables } from '../middleware/auth.js';

const codeBody = z.object({
  code: z.string().trim().min(1).max(32).optional(),
  referralCode: z.string().trim().min(1).max(32).optional(),
});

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

/** Validates a discount code and returns the resulting price (no side effects). */
app.post(
  '/discount',
  zValidator('json', z.object({ code: z.string().trim().min(1).max(32) })),
  async (c) => {
    const { code } = c.req.valid('json');
    const discount = await loadRedeemableDiscount(code);
    if (!discount) return c.json({ valid: false });
    const { finalCents, discountCents } = applyDiscount(env.SUBSCRIPTION_PRICE_CENTS, discount);
    return c.json({
      valid: true,
      code: discount.code,
      label: discountLabel(discount),
      finalCents,
      discountCents,
      durationMonths: discount.durationMonths,
    });
  },
);

/**
 * Starts a subscription. With Redsys configured, returns the redirect form for
 * the hosted payment page. Without it (dev / mockup), activates the
 * subscription directly so the gate can be tested end-to-end — this branch
 * never runs in production, where Redsys credentials are always set.
 * An optional discount `code` lowers the charged amount (and is stored on the
 * salon so the recurring loop applies it for the right number of charges).
 */
app.post('/checkout', zValidator('json', codeBody), async (c) => {
  const db = getDb();
  const salon = c.get('salon');
  const { code, referralCode } = c.req.valid('json');

  // Store the referral code if it's valid (a different real salon's code); the
  // reward is granted to the referrer only once this salon actually pays.
  const referredByCode =
    referralCode && (await referrerExists(referralCode, salon.id)) ? referralCode : null;

  let amountCents = env.SUBSCRIPTION_PRICE_CENTS;
  let discountUpdate: { discountCodeId: string; discountChargesRemaining: number | null } | null =
    null;
  if (code) {
    const discount = await loadRedeemableDiscount(code);
    if (!discount) throw new HTTPException(400, { message: 'invalid_code' });
    amountCents = applyDiscount(amountCents, discount).finalCents;
    // null durationMonths = forever; otherwise N charges. The first (this) charge
    // counts, so store remaining = durationMonths (decremented per recurring charge).
    discountUpdate = {
      discountCodeId: discount.id,
      discountChargesRemaining: discount.durationMonths ?? null,
    };
    await incrementRedemption(discount.id);
  }

  if (env.BILLING_MOCK === 'true' || !isBillingEnabled()) {
    await db
      .update(salons)
      .set({
        subscriptionStatus: 'active',
        currentPeriodEnd: addMonth(new Date()),
        canceledAt: null,
        ...(discountUpdate ?? {}),
        ...(referredByCode ? { referredByCode } : {}),
      })
      .where(eq(salons.id, salon.id));
    // Mock = payment is immediate, so grant the referral reward now.
    if (referredByCode) await creditReferral(salon.id);
    return c.json({ mock: true, amountCents });
  }

  const order = newOrderId();

  await db.insert(payments).values({ salonId: salon.id, order, amountCents, kind: 'initial' });
  if (discountUpdate || referredByCode) {
    await db
      .update(salons)
      .set({ ...(discountUpdate ?? {}), ...(referredByCode ? { referredByCode } : {}) })
      .where(eq(salons.id, salon.id));
  }

  const redirect = createSubscriptionRedirect({
    order,
    amountCents,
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
    // Grant the referral reward now that the first payment succeeded.
    await creditReferral(payment.salonId);
  }

  return c.json({ ok: true });
});
