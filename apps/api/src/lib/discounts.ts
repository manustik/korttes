import { type DiscountCode, discountCodes, getDb } from '@korttes/db';
import { applyDiscount } from '@korttes/shared';
import { and, eq, gt, isNull, or, sql } from 'drizzle-orm';

/**
 * Finds a discount code by its (case-insensitive) code that is currently
 * redeemable: active, not expired, and under its max-redemptions cap. Returns
 * null when not found or not redeemable. Used at checkout/apply time.
 */
export async function loadRedeemableDiscount(code: string): Promise<DiscountCode | null> {
  const db = getDb();
  const now = new Date();
  const row = await db.query.discountCodes.findFirst({
    where: and(
      eq(discountCodes.code, code.trim().toUpperCase()),
      eq(discountCodes.isActive, true),
      or(isNull(discountCodes.expiresAt), gt(discountCodes.expiresAt, now)),
    ),
  });
  if (!row) return null;
  if (row.maxRedemptions != null && row.timesRedeemed >= row.maxRedemptions) return null;
  return row;
}

/** Human label for the panel (e.g. "-50%" / "-5,00 €"). */
export function discountLabel(d: Pick<DiscountCode, 'kind' | 'value'>): string {
  return d.kind === 'percent'
    ? `-${d.value}%`
    : `-${(d.value / 100).toLocaleString('es-ES', { minimumFractionDigits: 2 })} €`;
}

/** Atomically bumps the redemption counter for a code. */
export async function incrementRedemption(id: string): Promise<void> {
  const db = getDb();
  await db
    .update(discountCodes)
    .set({ timesRedeemed: sql`${discountCodes.timesRedeemed} + 1` })
    .where(eq(discountCodes.id, id));
}

export { applyDiscount };
