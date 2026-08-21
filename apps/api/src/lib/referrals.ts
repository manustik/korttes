import { getDb, referrals, salons } from '@korttes/db';
import { and, count, eq, isNull } from 'drizzle-orm';
import { addMonth } from './billing.js';

// Unambiguous alphabet (no 0/O/1/I) — easy to read and share.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateReferralCode(len = 6): string {
  let out = '';
  for (let i = 0; i < len; i += 1) out += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  return out;
}

/** Returns the salon's referral code, lazily generating + saving one if missing. */
export async function ensureReferralCode(salonId: string): Promise<string> {
  const db = getDb();
  const salon = await db.query.salons.findFirst({ where: eq(salons.id, salonId) });
  if (salon?.referralCode) return salon.referralCode;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const code = generateReferralCode();
    try {
      const rows = await db
        .update(salons)
        .set({ referralCode: code })
        .where(and(eq(salons.id, salonId), isNull(salons.referralCode)))
        .returning({ code: salons.referralCode });
      if (rows[0]?.code) return rows[0].code;
      // Another request set it first — return the existing one.
      const fresh = await db.query.salons.findFirst({ where: eq(salons.id, salonId) });
      if (fresh?.referralCode) return fresh.referralCode;
    } catch {
      // Unique collision: retry with a new code.
    }
  }
  throw new Error('could not generate referral code');
}

/** How many referred salons this salon has earned a free month from. */
export async function referralCount(salonId: string): Promise<number> {
  const db = getDb();
  const [row] = await db
    .select({ n: count() })
    .from(referrals)
    .where(eq(referrals.referrerSalonId, salonId));
  return Number(row?.n ?? 0);
}

/** True when `code` belongs to a different, real salon. */
export async function referrerExists(code: string, selfSalonId: string): Promise<boolean> {
  const db = getDb();
  const referrer = await db.query.salons.findFirst({ where: eq(salons.referralCode, code) });
  return Boolean(referrer && referrer.id !== selfSalonId);
}

/**
 * Grant the referral reward when a referred salon pays its first subscription:
 * +1 free month to the referrer. Idempotent (one reward per referred salon) and
 * best-effort — never throws so it can't break the payment flow.
 */
export async function creditReferral(
  referredSalonId: string,
  options: { extendLocalPeriod?: boolean } = {},
): Promise<typeof salons.$inferSelect | null> {
  try {
    const db = getDb();
    const existing = await db.query.referrals.findFirst({
      where: eq(referrals.referredSalonId, referredSalonId),
    });
    if (existing) {
      return (
        (await db.query.salons.findFirst({ where: eq(salons.id, existing.referrerSalonId) })) ??
        null
      );
    }

    const referred = await db.query.salons.findFirst({ where: eq(salons.id, referredSalonId) });
    const code = referred?.referredByCode;
    if (!code) return null;

    const referrer = await db.query.salons.findFirst({ where: eq(salons.referralCode, code) });
    if (!referrer || referrer.id === referredSalonId) return null;

    const [inserted] = await db
      .insert(referrals)
      .values({ referrerSalonId: referrer.id, referredSalonId })
      .onConflictDoNothing({ target: referrals.referredSalonId })
      .returning();
    await db.update(salons).set({ referredByCode: null }).where(eq(salons.id, referredSalonId));
    if (!inserted) return referrer;

    if (options.extendLocalPeriod !== false) {
      const base =
        referrer.currentPeriodEnd && referrer.currentPeriodEnd > new Date()
          ? referrer.currentPeriodEnd
          : new Date();
      await db
        .update(salons)
        .set({ currentPeriodEnd: addMonth(base) })
        .where(eq(salons.id, referrer.id));
    }
    return referrer;
  } catch (err) {
    console.error('[referral] credit failed', err);
    return null;
  }
}
