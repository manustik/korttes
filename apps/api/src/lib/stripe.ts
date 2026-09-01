import { type DiscountCode, getDb, payments, type Salon, salons, stripeEvents } from '@korttes/db';
import { env } from '@korttes/shared/env';
import { eq, sql } from 'drizzle-orm';
import Stripe from 'stripe';
import { recordDiscountRedemption } from './discounts.js';
import { creditReferral } from './referrals.js';

let client: Stripe | null | undefined;

export function getStripe(): Stripe | null {
  if (client !== undefined) return client;
  client = env.STRIPE_SECRET_KEY ? new Stripe(env.STRIPE_SECRET_KEY) : null;
  return client;
}

export function isStripeEnabled(): boolean {
  return Boolean(
    env.STRIPE_SECRET_KEY &&
      env.STRIPE_WEBHOOK_SECRET &&
      env.STRIPE_PRICE_ID &&
      env.STRIPE_PRODUCT_ID,
  );
}

function idOf(value: string | { id: string } | null): string | null {
  if (!value) return null;
  return typeof value === 'string' ? value : value.id;
}

function subscriptionPeriodEnd(subscription: Stripe.Subscription): Date | null {
  const ends = subscription.items.data.map((item) => item.current_period_end).filter(Boolean);
  return ends.length > 0 ? new Date(Math.max(...ends) * 1000) : null;
}

function subscriptionUsesKorttesPrice(subscription: Stripe.Subscription): boolean {
  return subscription.items.data.some((item) => {
    const productId = idOf(item.price.product);
    return item.price.id === env.STRIPE_PRICE_ID && productId === env.STRIPE_PRODUCT_ID;
  });
}

export function checkoutCustomerOptions(
  customer: string | undefined,
  email: string,
): Pick<Stripe.Checkout.SessionCreateParams, 'customer' | 'customer_email' | 'customer_update'> {
  if (!customer) return { customer_email: email };
  return {
    customer,
    customer_update: {
      name: 'auto',
      address: 'auto',
    },
  };
}

export function checkoutDiscountOptions(
  couponId: string | null,
): Pick<Stripe.Checkout.SessionCreateParams, 'discounts'> {
  return couponId ? { discounts: [{ coupon: couponId }] } : {};
}

export function checkoutPaymentMethodOptions(): Pick<
  Stripe.Checkout.SessionCreateParams,
  'payment_method_collection'
> {
  return { payment_method_collection: 'always' };
}

function localSubscriptionStatus(status: Stripe.Subscription.Status) {
  if (status === 'active' || status === 'trialing') return 'active' as const;
  if (status === 'past_due' || status === 'unpaid' || status === 'paused') {
    return 'past_due' as const;
  }
  if (status === 'canceled' || status === 'incomplete_expired') return 'canceled' as const;
  return 'none' as const;
}

async function createDiscountCoupon(stripe: Stripe, salon: Salon, discount: DiscountCode) {
  const id = `kt_${discount.id.replaceAll('-', '').slice(0, 12)}_${salon.id.replaceAll('-', '').slice(0, 12)}`;
  try {
    return await stripe.coupons.retrieve(id);
  } catch (error) {
    if (
      !(error instanceof Stripe.errors.StripeInvalidRequestError) ||
      error.code !== 'resource_missing'
    ) {
      throw error;
    }
  }

  const duration =
    discount.durationMonths == null
      ? ({ duration: 'forever' } as const)
      : discount.durationMonths === 1
        ? ({ duration: 'once' } as const)
        : ({ duration: 'repeating', duration_in_months: discount.durationMonths } as const);

  return stripe.coupons.create(
    {
      id,
      name: `korttes · ${discount.code}`,
      ...(discount.kind === 'percent'
        ? { percent_off: discount.value }
        : { amount_off: Math.min(discount.value, env.SUBSCRIPTION_PRICE_CENTS), currency: 'eur' }),
      ...duration,
      applies_to: { products: [env.STRIPE_PRODUCT_ID!] },
      metadata: { app: 'korttes', discountCodeId: discount.id, salonId: salon.id },
    },
    { idempotencyKey: `korttes-coupon-${id}` },
  );
}

export async function createStripeCheckout(args: {
  salon: Salon;
  email: string;
  discount: DiscountCode | null;
}): Promise<string> {
  const stripe = getStripe();
  if (!stripe || !env.STRIPE_PRICE_ID) throw new Error('stripe_not_configured');

  const coupon = args.discount
    ? await createDiscountCoupon(stripe, args.salon, args.discount)
    : null;
  const metadata = { app: 'korttes', salonId: args.salon.id };
  const customer = args.salon.stripeCustomerId ?? undefined;
  const session = await stripe.checkout.sessions.create(
    {
      mode: 'subscription',
      line_items: [{ price: env.STRIPE_PRICE_ID, quantity: 1 }],
      client_reference_id: args.salon.id,
      ...checkoutCustomerOptions(customer, args.email),
      success_url: `${env.VITE_APP_URL}/activate?checkout=success`,
      cancel_url: `${env.VITE_APP_URL}/activate?checkout=cancelled`,
      branding_settings: {
        display_name: 'korttes',
        background_color: '#F6F6F1',
        button_color: '#111110',
        font_family: 'inter',
      },
      billing_address_collection: 'required',
      tax_id_collection: { enabled: true },
      ...checkoutPaymentMethodOptions(),
      ...checkoutDiscountOptions(coupon?.id ?? null),
      metadata,
      subscription_data: {
        description: 'Suscripción mensual a korttes',
        metadata,
      },
    },
    { idempotencyKey: `korttes-checkout-${args.salon.id}-${Date.now()}` },
  );

  if (!session.url) throw new Error('stripe_checkout_without_url');
  return session.url;
}

export async function createStripePortal(salon: Salon): Promise<string> {
  const stripe = getStripe();
  if (!stripe || !salon.stripeCustomerId) throw new Error('stripe_customer_missing');
  const session = await stripe.billingPortal.sessions.create({
    customer: salon.stripeCustomerId,
    return_url: `${env.VITE_APP_URL}/panel/settings/billing`,
    ...(env.STRIPE_PORTAL_CONFIGURATION_ID
      ? { configuration: env.STRIPE_PORTAL_CONFIGURATION_ID }
      : {}),
  });
  return session.url;
}

export async function cancelStripeSubscription(salon: Salon): Promise<void> {
  const stripe = getStripe();
  if (!stripe || !salon.stripeSubscriptionId) throw new Error('stripe_subscription_missing');
  const subscription = await stripe.subscriptions.update(salon.stripeSubscriptionId, {
    cancel_at_period_end: true,
  });
  await syncSubscription(subscription);
}

async function findSalonForSubscription(subscription: Stripe.Subscription) {
  const db = getDb();
  const byId = await db.query.salons.findFirst({
    where: eq(salons.stripeSubscriptionId, subscription.id),
  });
  if (byId) return byId;
  const salonId = subscription.metadata.salonId;
  if (!salonId || subscription.metadata.app !== 'korttes') return null;
  return db.query.salons.findFirst({ where: eq(salons.id, salonId) });
}

async function syncSubscription(subscription: Stripe.Subscription): Promise<Salon | null> {
  if (!subscriptionUsesKorttesPrice(subscription)) return null;
  const salon = await findSalonForSubscription(subscription);
  if (!salon) return null;

  const customerId = idOf(subscription.customer);
  const periodEnd = subscriptionPeriodEnd(subscription);
  const [updated] = await getDb()
    .update(salons)
    .set({
      subscriptionStatus: localSubscriptionStatus(subscription.status),
      stripeCustomerId: customerId,
      stripeSubscriptionId: subscription.id,
      stripePriceId: env.STRIPE_PRICE_ID,
      stripeSubscriptionStatus: subscription.status,
      stripeCancelAtPeriodEnd: subscription.cancel_at_period_end,
      currentPeriodEnd: periodEnd,
      canceledAt: subscription.canceled_at ? new Date(subscription.canceled_at * 1000) : null,
    })
    .where(eq(salons.id, salon.id))
    .returning();
  return updated ?? null;
}

function invoiceSubscriptionId(invoice: Stripe.Invoice): string | null {
  return idOf(invoice.parent?.subscription_details?.subscription ?? null);
}

export function refundPaymentState(amountCents: number, refundedAmountCents: number) {
  const refunded = Math.max(0, Math.min(amountCents, refundedAmountCents));
  return {
    refundedAmountCents: refunded,
    status:
      refunded >= amountCents
        ? ('refunded' as const)
        : refunded > 0
          ? ('partially_refunded' as const)
          : ('paid' as const),
  };
}

async function salonForInvoice(invoice: Stripe.Invoice): Promise<Salon | null> {
  const subscriptionId = invoiceSubscriptionId(invoice);
  if (!subscriptionId) return null;
  const mapped = await getDb().query.salons.findFirst({
    where: eq(salons.stripeSubscriptionId, subscriptionId),
  });
  if (mapped) return mapped;
  const metadata = invoice.parent?.subscription_details?.metadata;
  const salonId = metadata?.app === 'korttes' ? metadata.salonId : null;
  if (!salonId) return null;
  return (await getDb().query.salons.findFirst({ where: eq(salons.id, salonId) })) ?? null;
}

async function applyReferralMonth(stripe: Stripe, referredSalonId: string): Promise<void> {
  const referrer = await creditReferral(referredSalonId, { extendLocalPeriod: false });
  if (!referrer?.stripeSubscriptionId) return;

  const couponId = `kt_ref_${referredSalonId.replaceAll('-', '').slice(0, 20)}`;
  let coupon: Stripe.Coupon;
  try {
    coupon = await stripe.coupons.retrieve(couponId);
  } catch (error) {
    if (
      !(error instanceof Stripe.errors.StripeInvalidRequestError) ||
      error.code !== 'resource_missing'
    ) {
      throw error;
    }
    coupon = await stripe.coupons.create(
      {
        id: couponId,
        name: 'korttes · mes gratis por referido',
        percent_off: 100,
        duration: 'once',
        applies_to: { products: [env.STRIPE_PRODUCT_ID!] },
        metadata: { app: 'korttes', referredSalonId },
      },
      { idempotencyKey: `korttes-referral-${referredSalonId}` },
    );
  }

  const subscription = await stripe.subscriptions.retrieve(referrer.stripeSubscriptionId, {
    expand: ['discounts'],
  });
  const existingCoupons = subscription.discounts
    .map((discount) => (typeof discount === 'string' ? null : idOf(discount.source.coupon)))
    .filter((id): id is string => Boolean(id));
  if (existingCoupons.includes(coupon.id)) return;
  await stripe.subscriptions.update(subscription.id, {
    discounts: [...existingCoupons.map((id) => ({ coupon: id })), { coupon: coupon.id }],
  });
}

async function processStripeEvent(stripe: Stripe, event: Stripe.Event): Promise<void> {
  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object;
      if (session.metadata?.app !== 'korttes' || !session.subscription) return;
      const subscription = await stripe.subscriptions.retrieve(idOf(session.subscription)!);
      await syncSubscription(subscription);
      return;
    }
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
      await syncSubscription(event.data.object);
      return;
    case 'invoice.paid': {
      const invoice = event.data.object;
      const salon = await salonForInvoice(invoice);
      if (!salon) return;
      await getDb()
        .insert(payments)
        .values({
          salonId: salon.id,
          order: invoice.id,
          provider: 'stripe',
          amountCents: invoice.amount_paid,
          currency: invoice.currency.toUpperCase(),
          status: 'paid',
          kind: invoice.billing_reason === 'subscription_create' ? 'initial' : 'recurring',
          responseCode: invoice.status,
          paidAt: new Date(),
        })
        .onConflictDoUpdate({
          target: payments.order,
          set: {
            status: sql`case when ${payments.status} in ('refunded', 'partially_refunded') then ${payments.status} else 'paid'::payment_status end`,
            amountCents: invoice.amount_paid,
            paidAt: new Date(),
          },
        });
      const subscriptionId = invoiceSubscriptionId(invoice);
      if (subscriptionId)
        await syncSubscription(await stripe.subscriptions.retrieve(subscriptionId));
      if (invoice.billing_reason === 'subscription_create') {
        if (salon.discountCodeId) {
          await recordDiscountRedemption(salon.discountCodeId, salon);
        }
        await applyReferralMonth(stripe, salon.id);
      }
      return;
    }
    case 'invoice.payment_failed': {
      const invoice = event.data.object;
      const salon = await salonForInvoice(invoice);
      if (!salon) return;
      await getDb()
        .insert(payments)
        .values({
          salonId: salon.id,
          order: invoice.id,
          provider: 'stripe',
          amountCents: invoice.amount_due,
          currency: invoice.currency.toUpperCase(),
          status: 'failed',
          kind: invoice.billing_reason === 'subscription_create' ? 'initial' : 'recurring',
          responseCode: invoice.status,
        })
        .onConflictDoUpdate({ target: payments.order, set: { status: 'failed' } });
      await getDb()
        .update(salons)
        .set({ subscriptionStatus: 'past_due', stripeSubscriptionStatus: 'past_due' })
        .where(eq(salons.id, salon.id));
      return;
    }
    case 'charge.refunded': {
      const charge = event.data.object;
      const paymentIntentId = idOf(charge.payment_intent);
      if (!paymentIntentId) return;
      const invoicePayments = await stripe.invoicePayments.list({
        payment: { type: 'payment_intent', payment_intent: paymentIntentId },
        limit: 1,
      });
      const invoiceId = idOf(invoicePayments.data[0]?.invoice ?? null);
      if (!invoiceId) return;
      const invoice = await stripe.invoices.retrieve(invoiceId);
      const salon = await salonForInvoice(invoice);
      if (!salon) return;
      const refund = refundPaymentState(invoice.amount_paid, charge.amount_refunded);
      await getDb()
        .insert(payments)
        .values({
          salonId: salon.id,
          order: invoice.id,
          provider: 'stripe',
          amountCents: invoice.amount_paid,
          refundedAmountCents: refund.refundedAmountCents,
          currency: invoice.currency.toUpperCase(),
          status: refund.status,
          kind: invoice.billing_reason === 'subscription_create' ? 'initial' : 'recurring',
          responseCode: event.type,
          paidAt: invoice.status_transitions.paid_at
            ? new Date(invoice.status_transitions.paid_at * 1000)
            : null,
          refundedAt: new Date(event.created * 1000),
        })
        .onConflictDoUpdate({
          target: payments.order,
          set: {
            status: refund.status,
            refundedAmountCents: refund.refundedAmountCents,
            responseCode: event.type,
            refundedAt: new Date(event.created * 1000),
          },
        });
      return;
    }
    default:
      return;
  }
}

export async function handleStripeWebhook(rawBody: Buffer, signature: string): Promise<void> {
  const stripe = getStripe();
  if (!stripe || !env.STRIPE_WEBHOOK_SECRET) throw new Error('stripe_not_configured');
  const event = stripe.webhooks.constructEvent(rawBody, signature, env.STRIPE_WEBHOOK_SECRET);
  const object = event.data.object as { id?: string };
  const [claim] = await getDb()
    .insert(stripeEvents)
    .values({ id: event.id, eventType: event.type, objectId: object.id })
    .onConflictDoNothing({ target: stripeEvents.id })
    .returning({ id: stripeEvents.id });
  if (!claim) return;

  try {
    await processStripeEvent(stripe, event);
  } catch (error) {
    await getDb().delete(stripeEvents).where(eq(stripeEvents.id, event.id));
    throw error;
  }
}
