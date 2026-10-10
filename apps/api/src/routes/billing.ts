import { zValidator } from '@hono/zod-validator';
import { getDb, payments, salons } from '@korttes/db';
import { applyDiscount, isBillingMockEnabled, salonPlan } from '@korttes/shared';
import { env } from '@korttes/shared/env';
import { desc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { addMonth } from '../lib/billing.js';
import {
  discountLabel,
  loadRedeemableDiscount,
  recordDiscountRedemption,
} from '../lib/discounts.js';
import { creditReferral, referrerExists } from '../lib/referrals.js';
import {
  cancelStripeSubscription,
  createStripeCheckout,
  createStripePortal,
  handleStripeWebhook,
  isStripeEnabled,
} from '../lib/stripe.js';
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
    enabled: isStripeEnabled() || isBillingMockEnabled(env),
    provider: isStripeEnabled() ? 'stripe' : 'mock',
    priceCents: env.SUBSCRIPTION_PRICE_CENTS,
    plan: salonPlan(salon),
    suspended: salon.accessSuspended,
    status: salon.subscriptionStatus,
    currentPeriodEnd: salon.currentPeriodEnd,
    cancelAtPeriodEnd: salon.stripeCancelAtPeriodEnd,
    hasStripeSubscription: Boolean(salon.stripeSubscriptionId),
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
    const discount = await loadRedeemableDiscount(code, c.get('authUserId'));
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

/** Starts a Stripe-hosted subscription checkout (or local mock in development). */
app.post('/checkout', zValidator('json', codeBody), async (c) => {
  const db = getDb();
  const salon = c.get('salon');
  const { code, referralCode } = c.req.valid('json');
  if (salon.accessSuspended) throw new HTTPException(403, { message: 'salon_suspended' });

  // Store the referral code if it's valid (a different real salon's code); the
  // reward is granted to the referrer only once this salon actually pays.
  const referredByCode =
    referralCode && (await referrerExists(referralCode, salon.id)) ? referralCode : null;

  let amountCents = env.SUBSCRIPTION_PRICE_CENTS;
  let selectedDiscount: Awaited<ReturnType<typeof loadRedeemableDiscount>> = null;
  let discountUpdate: { discountCodeId: string | null; discountChargesRemaining: number | null } = {
    discountCodeId: null,
    discountChargesRemaining: null,
  };
  if (code) {
    selectedDiscount = await loadRedeemableDiscount(code, c.get('authUserId'));
    if (!selectedDiscount) throw new HTTPException(400, { message: 'invalid_code' });
    amountCents = applyDiscount(amountCents, selectedDiscount).finalCents;
    // null durationMonths = forever; otherwise N charges. The first (this) charge
    // counts, so store remaining = durationMonths (decremented per recurring charge).
    discountUpdate = {
      discountCodeId: selectedDiscount.id,
      discountChargesRemaining: selectedDiscount.durationMonths ?? null,
    };
  }

  if (isBillingMockEnabled(env)) {
    await db
      .update(salons)
      .set({
        subscriptionStatus: 'active',
        currentPeriodEnd: addMonth(new Date()),
        canceledAt: null,
        stripeCancelAtPeriodEnd: false,
        ...(discountUpdate ?? {}),
        ...(referredByCode ? { referredByCode } : {}),
      })
      .where(eq(salons.id, salon.id));
    // Mock = payment is immediate, so grant the referral reward now.
    if (referredByCode) await creditReferral(salon.id);
    if (selectedDiscount) await recordDiscountRedemption(selectedDiscount.id, salon);
    return c.json({ mock: true, amountCents });
  }

  if (isStripeEnabled()) {
    if (
      salon.stripeSubscriptionId &&
      (salon.subscriptionStatus === 'active' || salon.subscriptionStatus === 'past_due')
    ) {
      throw new HTTPException(409, { message: 'manage_existing_subscription' });
    }
    const email = c.get('authEmail');
    if (!email) throw new HTTPException(400, { message: 'account_email_missing' });
    const url = await createStripeCheckout({
      salon,
      email,
      discount: selectedDiscount,
    });
    await db
      .update(salons)
      .set({ ...discountUpdate, referredByCode })
      .where(eq(salons.id, salon.id));
    return c.json({ url, provider: 'stripe' });
  }

  throw new HTTPException(503, { message: 'billing_not_configured' });
});

/** Cancels the subscription. Access stays until the paid period ends. */
app.post('/cancel', async (c) => {
  const salon = c.get('salon');
  if (isStripeEnabled() && salon.stripeSubscriptionId) {
    await cancelStripeSubscription(salon);
    return c.json({ status: 'canceled' });
  }
  const db = getDb();
  const [updated] = await db
    .update(salons)
    .set({ stripeCancelAtPeriodEnd: true, canceledAt: new Date() })
    .where(eq(salons.id, c.get('salon').id))
    .returning();
  return c.json({ status: updated?.subscriptionStatus });
});

app.post('/portal', async (c) => {
  try {
    return c.json({ url: await createStripePortal(c.get('salon')) });
  } catch {
    throw new HTTPException(400, { message: 'stripe_customer_missing' });
  }
});

app.get('/payments', async (c) => {
  const db = getDb();
  const rows = await db
    .select({
      id: payments.id,
      amountCents: payments.amountCents,
      refundedAmountCents: payments.refundedAmountCents,
      status: payments.status,
      kind: payments.kind,
      createdAt: payments.createdAt,
      refundedAt: payments.refundedAt,
    })
    .from(payments)
    .where(eq(payments.salonId, c.get('salon').id))
    .orderBy(desc(payments.createdAt))
    .limit(50);
  return c.json({ payments: rows });
});

export const billingRoutes = app;

/** Public Stripe callback. Signature verification requires the untouched body. */
export const stripeWebhookRoutes = new Hono().post('/webhook', async (c) => {
  const signature = c.req.header('stripe-signature');
  if (!signature) throw new HTTPException(400, { message: 'missing_signature' });
  try {
    const rawBody = Buffer.from(await c.req.arrayBuffer());
    await handleStripeWebhook(rawBody, signature);
    return c.json({ received: true });
  } catch (error) {
    console.error('[stripe] webhook failed', error);
    throw new HTTPException(400, { message: 'invalid_webhook' });
  }
});
