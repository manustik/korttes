import { randomBytes } from 'node:crypto';
import {
  bookings,
  clientReferrals,
  clientSanctions,
  getDb,
  type Salon,
  type SalonClient,
  salonBlocks,
  salonClients,
} from '@korttes/db';
import { and, count, desc, eq, inArray, isNotNull, or, sql } from 'drizzle-orm';

function referralCode(): string {
  return `C${randomBytes(6).toString('hex').toUpperCase()}`;
}

export function normalizePhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const normalized = phone.trim().replace(/(?!^\+)[^0-9]/g, '');
  return normalized || null;
}

export async function ensureSalonClient(input: {
  salonId: string;
  customerId?: string | null;
  name: string;
  email?: string | null;
  phone?: string | null;
  source: 'online' | 'phone' | 'walk_in' | 'manual' | 'import';
  referredByCode?: string | null;
}): Promise<SalonClient> {
  const db = getDb();
  const email = input.email?.trim().toLowerCase() || null;
  const phone = normalizePhone(input.phone);

  let existing: SalonClient | undefined;
  if (input.customerId) {
    existing = await db.query.salonClients.findFirst({
      where: and(
        eq(salonClients.salonId, input.salonId),
        eq(salonClients.customerId, input.customerId),
      ),
    });
  } else if (phone || email) {
    existing = await db.query.salonClients.findFirst({
      where: and(
        eq(salonClients.salonId, input.salonId),
        or(
          phone ? eq(salonClients.phone, phone) : undefined,
          email ? eq(salonClients.email, email) : undefined,
        ),
      ),
      orderBy: [desc(salonClients.updatedAt)],
    });
  }

  if (existing) {
    const [updated] = await db
      .update(salonClients)
      .set({
        customerId: existing.customerId ?? input.customerId ?? null,
        name: input.name || existing.name,
        email: email ?? existing.email,
        phone: phone ?? existing.phone,
        referredByCode: existing.referredByCode ?? input.referredByCode ?? null,
        updatedAt: new Date(),
      })
      .where(eq(salonClients.id, existing.id))
      .returning();
    if (updated) return updated;
  }

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const [created] = await db
        .insert(salonClients)
        .values({
          salonId: input.salonId,
          customerId: input.customerId ?? null,
          name: input.name,
          email,
          phone,
          source: input.source,
          referralCode: referralCode(),
          referredByCode: input.referredByCode ?? null,
        })
        .returning();
      if (created) return created;
    } catch (error) {
      const code =
        (error as { cause?: { code?: string }; code?: string }).cause?.code ??
        (error as { code?: string }).code;
      if (code !== '23505') throw error;
      if (input.customerId) {
        const raced = await db.query.salonClients.findFirst({
          where: and(
            eq(salonClients.salonId, input.salonId),
            eq(salonClients.customerId, input.customerId),
          ),
        });
        if (raced) return raced;
      }
    }
  }
  throw new Error('salon_client_creation_failed');
}

export async function registerClientReferral(input: {
  salonId: string;
  referredSalonClientId: string;
  referralCode: string | null | undefined;
  referrerReward: string | null;
  referredReward: string | null;
}): Promise<void> {
  const code = input.referralCode?.trim().toUpperCase();
  if (!code) return;
  const db = getDb();
  const referrer = await db.query.salonClients.findFirst({
    where: and(eq(salonClients.salonId, input.salonId), eq(salonClients.referralCode, code)),
  });
  const referred = await db.query.salonClients.findFirst({
    where: and(
      eq(salonClients.id, input.referredSalonClientId),
      eq(salonClients.salonId, input.salonId),
    ),
  });
  if (!referrer || !referred || referrer.id === referred.id) return;

  await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(clientReferrals)
      .values({
        salonId: input.salonId,
        referrerSalonClientId: referrer.id,
        referredSalonClientId: referred.id,
        referrerReward: input.referrerReward,
        referredReward: input.referredReward,
      })
      .onConflictDoNothing()
      .returning({ id: clientReferrals.id });
    if (!created) return;
    await tx
      .update(salonClients)
      .set({ referredByCode: code, updatedAt: new Date() })
      .where(and(eq(salonClients.id, referred.id), eq(salonClients.salonId, input.salonId)));
  });
}

export interface ClientRiskProfile {
  class: 'new' | 'regular' | 'risk';
  score: number;
  completed: number;
  noShows: number;
  cancellations: number;
  isBlocked: boolean;
}

/** Deterministic, explainable no-show score; no opaque ML or paid data. */
export async function clientRiskProfile(input: {
  salonId: string;
  salonClientId: string;
  customerId?: string | null;
}): Promise<ClientRiskProfile> {
  const db = getDb();
  const history = await db
    .select({ status: bookings.status, startsAt: bookings.startsAt })
    .from(bookings)
    .where(
      and(
        eq(bookings.salonId, input.salonId),
        or(
          eq(bookings.salonClientId, input.salonClientId),
          input.customerId ? eq(bookings.customerId, input.customerId) : undefined,
        ),
      ),
    );
  const now = new Date();
  const completed = history.filter(
    (booking) =>
      booking.status === 'completed' || (booking.status === 'confirmed' && booking.startsAt < now),
  ).length;
  const noShows = history.filter((booking) => booking.status === 'no_show').length;
  const cancellations = history.filter((booking) => booking.status === 'cancelled').length;
  const attended = completed + noShows;
  const score = Math.min(
    100,
    Math.round((attended ? (noShows / attended) * 70 : 0) + Math.min(30, cancellations * 5)),
  );

  const [legacyBlock, latestSanction] = await Promise.all([
    input.customerId
      ? db.query.salonBlocks.findFirst({
          where: and(
            eq(salonBlocks.salonId, input.salonId),
            eq(salonBlocks.customerId, input.customerId),
          ),
        })
      : Promise.resolve(undefined),
    db.query.clientSanctions.findFirst({
      where: and(
        eq(clientSanctions.salonId, input.salonId),
        eq(clientSanctions.salonClientId, input.salonClientId),
        inArray(clientSanctions.action, ['blocked', 'unblocked']),
      ),
      orderBy: [desc(clientSanctions.createdAt)],
    }),
  ]);
  const isBlocked = Boolean(legacyBlock) || latestSanction?.action === 'blocked';
  const profileClass =
    completed + noShows === 0 ? 'new' : score >= 35 || noShows >= 2 ? 'risk' : 'regular';
  return { class: profileClass, score, completed, noShows, cancellations, isBlocked };
}

export function bookingNeedsConfirmation(salon: Salon, risk: ClientRiskProfile): boolean {
  if (
    salon.subscriptionStatus !== 'active' ||
    !salon.currentPeriodEnd ||
    salon.currentPeriodEnd <= new Date() ||
    salon.accessSuspended
  )
    return false;
  if (risk.class === 'new') return salon.newClientRequiresConfirmation;
  if (risk.class === 'risk') return salon.riskClientRequiresConfirmation;
  return salon.regularClientRequiresConfirmation;
}

export async function nextLocalInvoiceNumber(salonId: string): Promise<string> {
  const db = getDb();
  const year = new Date().getFullYear();
  const [row] = await db
    .select({ total: count() })
    .from(bookings)
    .where(
      and(
        eq(bookings.salonId, salonId),
        isNotNull(bookings.invoiceNumber),
        sql`extract(year from ${bookings.createdAt}) = ${year}`,
      ),
    );
  return `${year}-${String(Number(row?.total ?? 0) + 1).padStart(5, '0')}`;
}
