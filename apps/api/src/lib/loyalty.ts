import { bookings, getDb, loyaltyRedemptions } from '@korttes/db';
import { and, count, eq, lt } from 'drizzle-orm';

export interface LoyaltyStatus {
  /** Completed (past, confirmed) visits for this salon↔customer pair. */
  visits: number;
  /** Rewards already granted by the salon. */
  redeemed: number;
  /** Rewards the customer has earned but not yet been given. */
  rewardsAvailable: number;
}

/** Loyalty progress for a (salon, customer) pair. */
export async function loyaltyStatus(
  salonId: string,
  customerId: string,
  threshold: number,
): Promise<LoyaltyStatus> {
  const db = getDb();
  const [visitRow] = await db
    .select({ n: count() })
    .from(bookings)
    .where(
      and(
        eq(bookings.salonId, salonId),
        eq(bookings.customerId, customerId),
        eq(bookings.status, 'confirmed'),
        lt(bookings.startsAt, new Date()),
      ),
    );
  const [redeemRow] = await db
    .select({ n: count() })
    .from(loyaltyRedemptions)
    .where(
      and(
        eq(loyaltyRedemptions.salonId, salonId),
        eq(loyaltyRedemptions.customerId, customerId),
      ),
    );
  const visits = Number(visitRow?.n ?? 0);
  const redeemed = Number(redeemRow?.n ?? 0);
  const rewardsAvailable =
    threshold > 0 ? Math.max(0, Math.floor(visits / threshold) - redeemed) : 0;
  return { visits, redeemed, rewardsAvailable };
}
