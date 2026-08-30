import { bookings, getDb, loyaltyRedemptions } from '@korttes/db';
import { and, count, eq, inArray, lt } from 'drizzle-orm';

export interface LoyaltyStatus {
  /** Completed visits for this salon↔customer pair. */
  visits: number;
  /** Rewards already granted by the salon. */
  redeemed: number;
  /** Rewards the customer has earned but not yet been given. */
  rewardsAvailable: number;
}

export function availableRewards(value: number, threshold: number, redeemed: number): number {
  if (threshold <= 0) return 0;
  return Math.max(0, Math.floor(value / threshold) - redeemed);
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
        inArray(bookings.status, ['confirmed', 'completed']),
        lt(bookings.startsAt, new Date()),
      ),
    );
  const [redeemRow] = await db
    .select({ n: count() })
    .from(loyaltyRedemptions)
    .where(
      and(eq(loyaltyRedemptions.salonId, salonId), eq(loyaltyRedemptions.customerId, customerId)),
    );
  const visits = Number(visitRow?.n ?? 0);
  const redeemed = Number(redeemRow?.n ?? 0);
  const rewardsAvailable = availableRewards(visits, threshold, redeemed);
  return { visits, redeemed, rewardsAvailable };
}
