import {
  type DiscountCode,
  discountCodeRedemptions,
  discountCodes,
  getDb,
  type Salon,
} from '@korttes/db';
import { applyDiscount } from '@korttes/shared';
import { and, eq, gt, isNull, or, sql } from 'drizzle-orm';

/**
 * Finds a discount code by its (case-insensitive) code that is currently
 * redeemable: active, not expired, and under its max-redemptions cap. Returns
 * null when not found or not redeemable. Used at checkout/apply time.
 */
export async function loadRedeemableDiscount(
  code: string,
  authUserId: string,
): Promise<DiscountCode | null> {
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
  const previousRedemption = await db.query.discountCodeRedemptions.findFirst({
    where: and(
      eq(discountCodeRedemptions.discountCodeId, row.id),
      eq(discountCodeRedemptions.authUserId, authUserId),
    ),
    columns: { id: true },
  });
  if (previousRedemption) return null;
  return row;
}

/** Human label for the panel (e.g. "-50%" / "-5,00 €"). */
export function discountLabel(d: Pick<DiscountCode, 'kind' | 'value'>): string {
  return d.kind === 'percent'
    ? `-${d.value}%`
    : `-${(d.value / 100).toLocaleString('es-ES', { minimumFractionDigits: 2 })} €`;
}

/** Records a successful use once per account and increments the global counter once. */
export async function recordDiscountRedemption(
  discountCodeId: string,
  salon: Pick<Salon, 'id' | 'authUserId'>,
): Promise<boolean> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(discountCodeRedemptions)
      .values({
        discountCodeId,
        salonId: salon.id,
        authUserId: salon.authUserId,
      })
      .onConflictDoNothing({
        target: [discountCodeRedemptions.discountCodeId, discountCodeRedemptions.authUserId],
      })
      .returning({ id: discountCodeRedemptions.id });
    if (!inserted) return false;

    await tx
      .update(discountCodes)
      .set({ timesRedeemed: sql`${discountCodes.timesRedeemed} + 1` })
      .where(eq(discountCodes.id, discountCodeId));
    return true;
  });
}

export { applyDiscount };
