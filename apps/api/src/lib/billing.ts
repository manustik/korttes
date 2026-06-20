import { discountCodes, getDb, payments, type Salon, salons } from '@korttes/db';
import { applyDiscount } from '@korttes/shared';
import { env } from '@korttes/shared/env';
import { and, eq, lte, sql } from 'drizzle-orm';
import { chargeRecurring, isBillingEnabled, newOrderId } from './redsys.js';

const CHECK_INTERVAL_MS = 60 * 60 * 1000; // hourly
const PRODUCT_DESCRIPTION = 'korttes subscripcio mensual';

/** Adds one month to a date, clamping day overflow (e.g. Jan 31 → Feb 28). */
export function addMonth(from: Date): Date {
  const d = new Date(from);
  const day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + 1);
  if (d.getUTCDate() < day) d.setUTCDate(0); // rolled over → last day of target month
  return d;
}

/**
 * Resolves the amount to charge this period, applying any still-active discount
 * stored on the salon (discountChargesRemaining: null = forever, >0 = applies).
 */
async function recurringAmountCents(salon: Salon): Promise<number> {
  const base = env.SUBSCRIPTION_PRICE_CENTS;
  if (!salon.discountCodeId) return base;
  if (salon.discountChargesRemaining !== null && salon.discountChargesRemaining <= 0) return base;
  const discount = await getDb().query.discountCodes.findFirst({
    where: eq(discountCodes.id, salon.discountCodeId),
  });
  if (!discount) return base;
  return applyDiscount(base, discount).finalCents;
}

/** Charges a salon's stored card for the next period. Records a payment row. */
export async function chargeSalonRecurring(salon: Salon): Promise<boolean> {
  const db = getDb();
  if (!salon.cardToken || !salon.cardCofTxnid) return false;

  const amountCents = await recurringAmountCents(salon);
  const order = newOrderId();
  await db.insert(payments).values({ salonId: salon.id, order, amountCents, kind: 'recurring' });

  let result: { success: boolean; responseCode: string };
  try {
    result = await chargeRecurring({
      order,
      amountCents,
      token: salon.cardToken,
      cofTxnid: salon.cardCofTxnid,
      description: PRODUCT_DESCRIPTION,
    });
  } catch (err) {
    console.error(`[billing] charge error for salon ${salon.id}`, err);
    result = { success: false, responseCode: 'error' };
  }

  await db
    .update(payments)
    .set({
      status: result.success ? 'paid' : 'failed',
      responseCode: result.responseCode,
      paidAt: result.success ? sql`now()` : null,
    })
    .where(eq(payments.order, order));

  const base =
    salon.currentPeriodEnd && salon.currentPeriodEnd > new Date()
      ? salon.currentPeriodEnd
      : new Date();
  // On success, consume one discounted charge if the discount is finite.
  const consumesDiscount =
    result.success &&
    salon.discountCodeId != null &&
    salon.discountChargesRemaining != null &&
    salon.discountChargesRemaining > 0;
  await db
    .update(salons)
    .set(
      result.success
        ? {
            subscriptionStatus: 'active',
            currentPeriodEnd: addMonth(base),
            ...(consumesDiscount
              ? { discountChargesRemaining: salon.discountChargesRemaining! - 1 }
              : {}),
          }
        : { subscriptionStatus: 'past_due' },
    )
    .where(eq(salons.id, salon.id));

  return result.success;
}

/**
 * Charges every subscription whose paid-through date has passed. Each salon is
 * claimed by bumping current_period_end forward atomically before charging, so
 * concurrent ticks never double-charge.
 */
async function processDueSubscriptions(): Promise<void> {
  const db = getDb();
  const due = await db
    .select()
    .from(salons)
    .where(and(eq(salons.subscriptionStatus, 'active'), lte(salons.currentPeriodEnd, new Date())))
    .limit(100);

  for (const salon of due) {
    // Claim: only proceed if this row still shows the same period end.
    const claimed = await db
      .update(salons)
      .set({ subscriptionStatus: 'past_due' })
      .where(
        and(
          eq(salons.id, salon.id),
          eq(salons.subscriptionStatus, 'active'),
          lte(salons.currentPeriodEnd, new Date()),
        ),
      )
      .returning({ id: salons.id });
    if (claimed.length === 0) continue;
    await chargeSalonRecurring(salon);
  }
}

export function startBillingLoop(): void {
  if (env.BILLING_MOCK === 'true' || !isBillingEnabled()) {
    console.log('[billing] mock/disabled — recurring loop not started');
    return;
  }
  const tick = () => processDueSubscriptions().catch((err) => console.error('[billing]', err));
  tick();
  setInterval(tick, CHECK_INTERVAL_MS);
  console.log(`[billing] loop started (every ${CHECK_INTERVAL_MS / 60000} min)`);
}
