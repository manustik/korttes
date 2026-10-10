import { zValidator } from '@hono/zod-validator';
import {
  bookings,
  clientEntitlements,
  clientOffers,
  clientReferrals,
  clientSanctions,
  entitlementUsages,
  getDb,
  loyaltyProgramRedemptions,
  loyaltyPrograms,
  promotions,
  salonClients,
  salons,
  services,
  stylists,
} from '@korttes/db';
import { dateSchema, hasProPlan, promotionFieldsSchema, promotionSchema } from '@korttes/shared';
import { and, asc, count, desc, eq, inArray, lt, or } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { pgErrorCode } from '../lib/booking.js';
import { availableRewards } from '../lib/loyalty.js';
import { clientRiskProfile, ensureSalonClient } from '../lib/salon-client.js';
import {
  requireAuth,
  requireSalon,
  requireSalonAccess,
  type SalonVariables,
} from '../middleware/auth.js';
import { requirePlanFeature } from '../middleware/plans.js';

const app = new Hono<{ Variables: SalonVariables }>();
app.use('*', requireAuth);
app.use('*', requireSalon);
app.use('*', requireSalonAccess);
app.use('*', requirePlanFeature);

function assertClientFields(salon: typeof salons.$inferSelect, body: Record<string, unknown>) {
  if (
    !hasProPlan(salon) &&
    Object.keys(body).some((key) => !['name', 'email', 'phone'].includes(key))
  ) {
    throw new HTTPException(402, { message: 'pro_required' });
  }
}

const clientInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.string().trim().email().max(120).nullable().optional(),
  phone: z.string().trim().max(32).nullable().optional(),
  birthday: dateSchema.nullable().optional(),
  preferences: z.string().trim().max(1000).nullable().optional(),
  allergies: z.string().trim().max(1000).nullable().optional(),
  styleNotes: z.string().trim().max(2000).nullable().optional(),
  internalNotes: z.string().trim().max(3000).optional(),
  marketingConsent: z.boolean().optional(),
});

const loyaltyProgramSchema = z.object({
  serviceId: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(2).max(100),
  metric: z.enum(['visits', 'spend', 'service_visits']),
  threshold: z.number().int().min(1).max(10_000_000),
  reward: z.string().trim().min(2).max(280),
  isActive: z.boolean().optional(),
});

const offerSchema = z.object({
  serviceId: z.string().uuid().nullable().optional(),
  kind: z.enum(['pack', 'membership', 'gift_card']),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(600).nullable().optional(),
  priceCents: z.number().int().min(0).max(10_000_000),
  includedUnits: z.number().int().min(1).max(1000).nullable().optional(),
  balanceCents: z.number().int().min(0).max(10_000_000).nullable().optional(),
  validityDays: z.number().int().min(1).max(3650).nullable().optional(),
  isActive: z.boolean().optional(),
});

async function assertOwnedService(salonId: string, serviceId: string | null | undefined) {
  if (!serviceId) return;
  const service = await getDb().query.services.findFirst({
    where: and(eq(services.id, serviceId), eq(services.salonId, salonId)),
  });
  if (!service) throw new HTTPException(404, { message: 'Service not found' });
}

function assertOfferConfiguration(offer: z.infer<typeof offerSchema>) {
  if (offer.kind === 'gift_card') {
    if (offer.balanceCents == null || offer.balanceCents <= 0) {
      throw new HTTPException(400, { message: 'positive_balance_required' });
    }
    if (offer.includedUnits != null) {
      throw new HTTPException(400, { message: 'gift_card_cannot_have_units' });
    }
    return;
  }
  if (offer.includedUnits == null || offer.includedUnits < 1) {
    throw new HTTPException(400, { message: 'included_units_required' });
  }
  if (offer.balanceCents != null) {
    throw new HTTPException(400, { message: 'session_offer_cannot_have_balance' });
  }
}

function isCompleted(status: string, startsAt: Date, now = new Date()): boolean {
  return status === 'completed' || (status === 'confirmed' && startsAt < now);
}

function birthdaySoon(birthday: string | null, now = new Date()): boolean {
  if (!birthday) return false;
  const [, month, day] = birthday.split('-').map(Number);
  if (!month || !day) return false;
  const current = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  let next = Date.UTC(now.getUTCFullYear(), month - 1, day);
  if (next < current) next = Date.UTC(now.getUTCFullYear() + 1, month - 1, day);
  return next - current <= 30 * 86_400_000;
}

function clientSegments(args: {
  visits: number;
  spentCents: number;
  noShows: number;
  lastVisit: Date | null;
  birthday: string | null;
  blocked: boolean;
  vipVisitThreshold: number;
  vipSpendThresholdCents: number;
  inactiveAfterDays: number;
}): string[] {
  const segments: string[] = [];
  if (args.visits === 0) segments.push('new');
  else segments.push('regular');
  if (args.visits >= args.vipVisitThreshold || args.spentCents >= args.vipSpendThresholdCents) {
    segments.push('vip');
  }
  if (
    args.lastVisit &&
    args.lastVisit.getTime() < Date.now() - args.inactiveAfterDays * 86_400_000
  ) {
    segments.push('inactive');
  }
  if (args.noShows >= 2) segments.push('risk');
  if (birthdaySoon(args.birthday)) segments.push('birthday_soon');
  if (args.blocked) segments.push('blocked');
  return segments;
}

app.get(
  '/crm/clients',
  zValidator(
    'query',
    z.object({
      q: z.string().trim().max(100).optional(),
      segment: z
        .enum(['all', 'new', 'regular', 'vip', 'inactive', 'risk', 'birthday_soon', 'blocked'])
        .optional(),
    }),
  ),
  async (c) => {
    const db = getDb();
    const salon = c.get('salon');
    const { q, segment = 'all' } = c.req.valid('query');
    if (segment !== 'all' && !hasProPlan(salon))
      throw new HTTPException(402, { message: 'pro_required' });
    const [clients, bookingRows, sanctions] = await Promise.all([
      db.query.salonClients.findMany({
        where: eq(salonClients.salonId, salon.id),
        orderBy: [asc(salonClients.name)],
      }),
      db.query.bookings.findMany({
        where: eq(bookings.salonId, salon.id),
        orderBy: [desc(bookings.startsAt)],
      }),
      db.query.clientSanctions.findMany({
        where: and(
          eq(clientSanctions.salonId, salon.id),
          inArray(clientSanctions.action, ['blocked', 'unblocked']),
        ),
        orderBy: [desc(clientSanctions.createdAt)],
      }),
    ]);
    const latestSanction = new Map<string, (typeof sanctions)[number]>();
    for (const sanction of sanctions) {
      if (!latestSanction.has(sanction.salonClientId)) {
        latestSanction.set(sanction.salonClientId, sanction);
      }
    }
    const byClient = new Map<string, typeof bookingRows>();
    for (const booking of bookingRows) {
      if (!booking.salonClientId) continue;
      const rows = byClient.get(booking.salonClientId) ?? [];
      rows.push(booking);
      byClient.set(booking.salonClientId, rows);
    }
    const normalizedQuery = q?.toLocaleLowerCase('es') ?? '';
    const result = clients
      .map((client) => {
        const rows = byClient.get(client.id) ?? [];
        const completed = rows.filter((booking) => isCompleted(booking.status, booking.startsAt));
        const noShows = rows.filter((booking) => booking.status === 'no_show').length;
        const cancelled = rows.filter((booking) => booking.status === 'cancelled').length;
        const spentCents = completed.reduce((sum, booking) => sum + booking.priceCentsSnapshot, 0);
        const lastVisit = completed[0]?.startsAt ?? null;
        const nextBooking = rows
          .filter((booking) => booking.status === 'confirmed' && booking.startsAt > new Date())
          .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())[0];
        const blocked = latestSanction.get(client.id)?.action === 'blocked';
        return {
          ...client,
          visits: completed.length,
          noShows,
          cancelled,
          spentCents,
          lastVisit,
          nextBooking: nextBooking?.startsAt ?? null,
          segments: clientSegments({
            visits: completed.length,
            spentCents,
            noShows,
            lastVisit,
            birthday: client.birthday,
            blocked,
            vipVisitThreshold: salon.vipVisitThreshold,
            vipSpendThresholdCents: salon.vipSpendThresholdCents,
            inactiveAfterDays: salon.inactiveAfterDays,
          }),
        };
      })
      .filter((client) => {
        if (segment !== 'all' && !client.segments.includes(segment)) return false;
        if (!normalizedQuery) return true;
        return [client.name, client.email, client.phone]
          .filter(Boolean)
          .some((value) => value?.toLocaleLowerCase('es').includes(normalizedQuery));
      });
    return c.json({
      clients: hasProPlan(salon)
        ? result
        : result.map((client) => ({
            id: client.id,
            name: client.name,
            email: client.email,
            phone: client.phone,
            visits: client.visits,
            noShows: client.noShows,
            lastVisit: client.lastVisit,
            nextBooking: client.nextBooking,
          })),
    });
  },
);

app.post('/crm/clients', zValidator('json', clientInputSchema), async (c) => {
  const body = c.req.valid('json');
  assertClientFields(c.get('salon'), body);
  const client = await ensureSalonClient({
    salonId: c.get('salon').id,
    name: body.name,
    email: body.email,
    phone: body.phone,
    source: 'manual',
  });
  const db = getDb();
  const [updated] = await db
    .update(salonClients)
    .set({
      birthday: body.birthday,
      preferences: body.preferences,
      allergies: body.allergies,
      styleNotes: body.styleNotes,
      internalNotes: body.internalNotes,
      marketingConsent: body.marketingConsent,
      updatedAt: new Date(),
    })
    .where(eq(salonClients.id, client.id))
    .returning();
  return c.json({ client: updated ?? client }, 201);
});

app.get('/crm/clients/:id', async (c) => {
  const db = getDb();
  const salon = c.get('salon');
  const client = await db.query.salonClients.findFirst({
    where: and(eq(salonClients.id, c.req.param('id')), eq(salonClients.salonId, salon.id)),
  });
  if (!client) throw new HTTPException(404, { message: 'Client not found' });
  if (!hasProPlan(salon)) {
    const history = await db
      .select({
        id: bookings.id,
        startsAt: bookings.startsAt,
        endsAt: bookings.endsAt,
        status: bookings.status,
        serviceName: bookings.serviceNameSnapshot,
        stylistName: stylists.name,
      })
      .from(bookings)
      .innerJoin(stylists, eq(stylists.id, bookings.stylistId))
      .where(and(eq(bookings.salonId, salon.id), eq(bookings.salonClientId, client.id)))
      .orderBy(desc(bookings.startsAt));
    return c.json({
      client: { id: client.id, name: client.name, email: client.email, phone: client.phone },
      history,
    });
  }
  const [history, sanctions, entitlements, risk] = await Promise.all([
    db
      .select({
        id: bookings.id,
        startsAt: bookings.startsAt,
        endsAt: bookings.endsAt,
        status: bookings.status,
        source: bookings.source,
        serviceName: bookings.serviceNameSnapshot,
        priceCents: bookings.priceCentsSnapshot,
        stylistName: stylists.name,
        cancellationReason: bookings.cancellationReason,
      })
      .from(bookings)
      .innerJoin(stylists, eq(stylists.id, bookings.stylistId))
      .where(and(eq(bookings.salonId, salon.id), eq(bookings.salonClientId, client.id)))
      .orderBy(desc(bookings.startsAt)),
    db.query.clientSanctions.findMany({
      where: eq(clientSanctions.salonClientId, client.id),
      orderBy: [desc(clientSanctions.createdAt)],
    }),
    db
      .select({
        id: clientEntitlements.id,
        status: clientEntitlements.status,
        unitsRemaining: clientEntitlements.unitsRemaining,
        balanceCents: clientEntitlements.balanceCents,
        startsAt: clientEntitlements.startsAt,
        endsAt: clientEntitlements.endsAt,
        offerName: clientOffers.name,
        offerKind: clientOffers.kind,
      })
      .from(clientEntitlements)
      .innerJoin(clientOffers, eq(clientOffers.id, clientEntitlements.offerId))
      .where(eq(clientEntitlements.salonClientId, client.id))
      .orderBy(desc(clientEntitlements.createdAt)),
    clientRiskProfile({
      salonId: salon.id,
      salonClientId: client.id,
      customerId: client.customerId,
    }),
  ]);
  return c.json({ client, history, sanctions, entitlements, risk });
});

app.patch('/crm/clients/:id', zValidator('json', clientInputSchema.partial()), async (c) => {
  assertClientFields(c.get('salon'), c.req.valid('json'));
  const db = getDb();
  const [client] = await db
    .update(salonClients)
    .set({ ...c.req.valid('json'), updatedAt: new Date() })
    .where(and(eq(salonClients.id, c.req.param('id')), eq(salonClients.salonId, c.get('salon').id)))
    .returning();
  if (!client) throw new HTTPException(404, { message: 'Client not found' });
  return c.json({ client });
});

const crmSettingsSchema = z.object({
  birthdayCampaignEnabled: z.boolean(),
  birthdayCampaignMessage: z.string().trim().max(280).nullable(),
  clientReferralEnabled: z.boolean(),
  clientReferralReward: z.string().trim().max(280).nullable(),
  clientReferralWelcomeReward: z.string().trim().max(280).nullable(),
  vipVisitThreshold: z.number().int().min(1).max(1000),
  vipSpendThresholdCents: z.number().int().min(0).max(100_000_000),
  inactiveAfterDays: z.number().int().min(1).max(3650),
});

app.get('/crm/settings', (c) => {
  const salon = c.get('salon');
  return c.json({
    birthdayCampaignEnabled: salon.birthdayCampaignEnabled,
    birthdayCampaignMessage: salon.birthdayCampaignMessage,
    clientReferralEnabled: salon.clientReferralEnabled,
    clientReferralReward: salon.clientReferralReward,
    clientReferralWelcomeReward: salon.clientReferralWelcomeReward,
    vipVisitThreshold: salon.vipVisitThreshold,
    vipSpendThresholdCents: salon.vipSpendThresholdCents,
    inactiveAfterDays: salon.inactiveAfterDays,
  });
});

app.patch('/crm/settings', zValidator('json', crmSettingsSchema), async (c) => {
  const db = getDb();
  const [salon] = await db
    .update(salons)
    .set(c.req.valid('json'))
    .where(eq(salons.id, c.get('salon').id))
    .returning();
  return c.json({ salon });
});

app.get('/crm/loyalty-programs', async (c) => {
  const programs = await getDb().query.loyaltyPrograms.findMany({
    where: eq(loyaltyPrograms.salonId, c.get('salon').id),
    orderBy: [asc(loyaltyPrograms.createdAt)],
  });
  return c.json({ programs });
});

app.post('/crm/loyalty-programs', zValidator('json', loyaltyProgramSchema), async (c) => {
  const db = getDb();
  const body = c.req.valid('json');
  if (body.metric === 'service_visits' && !body.serviceId) {
    throw new HTTPException(400, { message: 'service_required' });
  }
  await assertOwnedService(c.get('salon').id, body.serviceId);
  const [program] = await db
    .insert(loyaltyPrograms)
    .values({ ...body, salonId: c.get('salon').id })
    .returning();
  return c.json({ program }, 201);
});

app.patch(
  '/crm/loyalty-programs/:id',
  zValidator('json', loyaltyProgramSchema.partial()),
  async (c) => {
    const db = getDb();
    const salonId = c.get('salon').id;
    const current = await db.query.loyaltyPrograms.findFirst({
      where: and(eq(loyaltyPrograms.id, c.req.param('id')), eq(loyaltyPrograms.salonId, salonId)),
    });
    if (!current) throw new HTTPException(404, { message: 'Program not found' });
    const body = c.req.valid('json');
    const next = { ...current, ...body };
    if (next.metric === 'service_visits' && !next.serviceId) {
      throw new HTTPException(400, { message: 'service_required' });
    }
    await assertOwnedService(salonId, next.serviceId);
    const [program] = await db
      .update(loyaltyPrograms)
      .set({ ...body, updatedAt: new Date() })
      .where(and(eq(loyaltyPrograms.id, c.req.param('id')), eq(loyaltyPrograms.salonId, salonId)))
      .returning();
    if (!program) throw new HTTPException(404, { message: 'Program not found' });
    return c.json({ program });
  },
);

app.delete('/crm/loyalty-programs/:id', async (c) => {
  const db = getDb();
  const [deleted] = await db
    .delete(loyaltyPrograms)
    .where(
      and(
        eq(loyaltyPrograms.id, c.req.param('id')),
        eq(loyaltyPrograms.salonId, c.get('salon').id),
      ),
    )
    .returning({ id: loyaltyPrograms.id });
  if (!deleted) throw new HTTPException(404, { message: 'Program not found' });
  return c.json({ deleted: true });
});

async function loyaltyProgress(programId: string, salonClientId: string) {
  const db = getDb();
  const program = await db.query.loyaltyPrograms.findFirst({
    where: eq(loyaltyPrograms.id, programId),
  });
  if (!program) return null;
  const [rows, redemptionRows] = await Promise.all([
    db.query.bookings.findMany({
      where: and(
        eq(bookings.salonId, program.salonId),
        eq(bookings.salonClientId, salonClientId),
        program.serviceId ? eq(bookings.serviceId, program.serviceId) : undefined,
        or(
          eq(bookings.status, 'completed'),
          and(eq(bookings.status, 'confirmed'), lt(bookings.startsAt, new Date())),
        ),
      ),
    }),
    db
      .select({ total: count() })
      .from(loyaltyProgramRedemptions)
      .where(
        and(
          eq(loyaltyProgramRedemptions.programId, program.id),
          eq(loyaltyProgramRedemptions.salonClientId, salonClientId),
        ),
      ),
  ]);
  const value =
    program.metric === 'spend'
      ? rows.reduce((sum, booking) => sum + booking.priceCentsSnapshot, 0)
      : rows.length;
  const redeemed = Number(redemptionRows[0]?.total ?? 0);
  return {
    program,
    value,
    redeemed,
    available: availableRewards(value, program.threshold, redeemed),
  };
}

app.get('/crm/clients/:clientId/loyalty', async (c) => {
  const db = getDb();
  const salonId = c.get('salon').id;
  const client = await db.query.salonClients.findFirst({
    where: and(eq(salonClients.id, c.req.param('clientId')), eq(salonClients.salonId, salonId)),
  });
  if (!client) throw new HTTPException(404, { message: 'Client not found' });
  const programs = await db.query.loyaltyPrograms.findMany({
    where: and(eq(loyaltyPrograms.salonId, salonId), eq(loyaltyPrograms.isActive, true)),
  });
  const progress = await Promise.all(
    programs.map((program) => loyaltyProgress(program.id, client.id)),
  );
  return c.json({ progress: progress.filter(Boolean) });
});

app.post(
  '/crm/loyalty-programs/:id/redeem',
  zValidator('json', z.object({ salonClientId: z.string().uuid() })),
  async (c) => {
    const db = getDb();
    const salonId = c.get('salon').id;
    const salonClientId = c.req.valid('json').salonClientId;
    const result = await db.transaction(async (tx) => {
      const [client] = await tx
        .select({ id: salonClients.id })
        .from(salonClients)
        .where(and(eq(salonClients.id, salonClientId), eq(salonClients.salonId, salonId)))
        .for('update');
      if (!client) throw new HTTPException(404, { message: 'Client not found' });
      const program = await tx.query.loyaltyPrograms.findFirst({
        where: and(eq(loyaltyPrograms.id, c.req.param('id')), eq(loyaltyPrograms.salonId, salonId)),
      });
      if (!program) throw new HTTPException(404, { message: 'Program not found' });
      const [bookingRows, redemptionRows] = await Promise.all([
        tx.query.bookings.findMany({
          where: and(
            eq(bookings.salonId, salonId),
            eq(bookings.salonClientId, client.id),
            program.serviceId ? eq(bookings.serviceId, program.serviceId) : undefined,
            or(
              eq(bookings.status, 'completed'),
              and(eq(bookings.status, 'confirmed'), lt(bookings.startsAt, new Date())),
            ),
          ),
        }),
        tx
          .select({ total: count() })
          .from(loyaltyProgramRedemptions)
          .where(
            and(
              eq(loyaltyProgramRedemptions.programId, program.id),
              eq(loyaltyProgramRedemptions.salonClientId, client.id),
            ),
          ),
      ]);
      const value =
        program.metric === 'spend'
          ? bookingRows.reduce((sum, booking) => sum + booking.priceCentsSnapshot, 0)
          : bookingRows.length;
      const redeemed = Number(redemptionRows[0]?.total ?? 0);
      if (availableRewards(value, program.threshold, redeemed) < 1) {
        throw new HTTPException(409, { message: 'reward_not_available' });
      }
      const [redemption] = await tx
        .insert(loyaltyProgramRedemptions)
        .values({ programId: program.id, salonClientId: client.id })
        .returning();
      return { redemption, reward: program.reward };
    });
    return c.json(result, 201);
  },
);

app.get('/crm/offers', async (c) => {
  const offers = await getDb().query.clientOffers.findMany({
    where: eq(clientOffers.salonId, c.get('salon').id),
    orderBy: [asc(clientOffers.createdAt)],
  });
  return c.json({ offers });
});

app.post('/crm/offers', zValidator('json', offerSchema), async (c) => {
  const db = getDb();
  const body = c.req.valid('json');
  assertOfferConfiguration(body);
  await assertOwnedService(c.get('salon').id, body.serviceId);
  const [offer] = await db
    .insert(clientOffers)
    .values({ ...body, salonId: c.get('salon').id })
    .returning();
  return c.json({ offer }, 201);
});

app.patch('/crm/offers/:id', zValidator('json', offerSchema.partial()), async (c) => {
  const db = getDb();
  const salonId = c.get('salon').id;
  const current = await db.query.clientOffers.findFirst({
    where: and(eq(clientOffers.id, c.req.param('id')), eq(clientOffers.salonId, salonId)),
  });
  if (!current) throw new HTTPException(404, { message: 'Offer not found' });
  const body = c.req.valid('json');
  const next = { ...current, ...body };
  assertOfferConfiguration(next);
  await assertOwnedService(salonId, next.serviceId);
  const [offer] = await db
    .update(clientOffers)
    .set({ ...body, updatedAt: new Date() })
    .where(and(eq(clientOffers.id, c.req.param('id')), eq(clientOffers.salonId, salonId)))
    .returning();
  if (!offer) throw new HTTPException(404, { message: 'Offer not found' });
  return c.json({ offer });
});

app.delete('/crm/offers/:id', async (c) => {
  const db = getDb();
  const [offer] = await db
    .update(clientOffers)
    .set({ isActive: false, updatedAt: new Date() })
    .where(and(eq(clientOffers.id, c.req.param('id')), eq(clientOffers.salonId, c.get('salon').id)))
    .returning();
  if (!offer) throw new HTTPException(404, { message: 'Offer not found' });
  return c.json({ offer });
});

app.post(
  '/crm/offers/:id/issue',
  zValidator(
    'json',
    z.object({
      salonClientId: z.string().uuid(),
      paymentMethod: z.enum(['cash', 'card', 'transfer', 'bizum', 'other']).nullable().optional(),
      amountPaidCents: z.number().int().min(0).max(10_000_000).optional(),
    }),
  ),
  async (c) => {
    const db = getDb();
    const body = c.req.valid('json');
    const [offer, client] = await Promise.all([
      db.query.clientOffers.findFirst({
        where: and(
          eq(clientOffers.id, c.req.param('id')),
          eq(clientOffers.salonId, c.get('salon').id),
          eq(clientOffers.isActive, true),
        ),
      }),
      db.query.salonClients.findFirst({
        where: and(
          eq(salonClients.id, body.salonClientId),
          eq(salonClients.salonId, c.get('salon').id),
        ),
      }),
    ]);
    if (!offer || !client) throw new HTTPException(404, { message: 'Offer or client not found' });
    const endsAt = offer.validityDays
      ? new Date(Date.now() + offer.validityDays * 86_400_000)
      : null;
    const [entitlement] = await db
      .insert(clientEntitlements)
      .values({
        offerId: offer.id,
        salonClientId: client.id,
        unitsRemaining: offer.includedUnits,
        balanceCents: offer.balanceCents,
        endsAt,
        paymentMethod: body.paymentMethod,
        amountPaidCents: body.amountPaidCents ?? offer.priceCents,
      })
      .returning();
    return c.json({ entitlement }, 201);
  },
);

app.post(
  '/crm/entitlements/:id/use',
  zValidator(
    'json',
    z.object({
      bookingId: z.string().uuid().nullable().optional(),
      units: z.number().int().min(0).max(1000).default(0),
      amountCents: z.number().int().min(0).max(10_000_000).default(0),
    }),
  ),
  async (c) => {
    const db = getDb();
    const body = c.req.valid('json');
    if (body.units === 0 && body.amountCents === 0) {
      throw new HTTPException(400, { message: 'usage_required' });
    }
    const result = await db.transaction(async (tx) => {
      const [current] = await tx
        .select({
          id: clientEntitlements.id,
          salonClientId: clientEntitlements.salonClientId,
          unitsRemaining: clientEntitlements.unitsRemaining,
          balanceCents: clientEntitlements.balanceCents,
          status: clientEntitlements.status,
          endsAt: clientEntitlements.endsAt,
        })
        .from(clientEntitlements)
        .innerJoin(clientOffers, eq(clientOffers.id, clientEntitlements.offerId))
        .where(
          and(
            eq(clientEntitlements.id, c.req.param('id')),
            eq(clientOffers.salonId, c.get('salon').id),
          ),
        )
        .for('update');
      if (current?.status !== 'active') {
        throw new HTTPException(404, { message: 'Entitlement not found' });
      }
      if (current.endsAt && current.endsAt <= new Date()) {
        await tx
          .update(clientEntitlements)
          .set({ status: 'expired' })
          .where(eq(clientEntitlements.id, current.id));
        return { error: 'entitlement_expired' as const };
      }
      if (body.bookingId) {
        const booking = await tx.query.bookings.findFirst({
          where: and(
            eq(bookings.id, body.bookingId),
            eq(bookings.salonId, c.get('salon').id),
            eq(bookings.salonClientId, current.salonClientId),
          ),
        });
        if (!booking) throw new HTTPException(404, { message: 'Booking not found' });
      }
      if (current.unitsRemaining != null && body.units > current.unitsRemaining) {
        throw new HTTPException(409, { message: 'not_enough_units' });
      }
      if (current.balanceCents != null && body.amountCents > current.balanceCents) {
        throw new HTTPException(409, { message: 'not_enough_balance' });
      }
      const unitsRemaining =
        current.unitsRemaining == null ? null : current.unitsRemaining - body.units;
      const balanceCents =
        current.balanceCents == null ? null : current.balanceCents - body.amountCents;
      const exhausted = unitsRemaining === 0 || balanceCents === 0;
      await tx.insert(entitlementUsages).values({
        entitlementId: current.id,
        bookingId: body.bookingId,
        units: body.units,
        amountCents: body.amountCents,
      });
      await tx
        .update(clientEntitlements)
        .set({ unitsRemaining, balanceCents, status: exhausted ? 'used' : 'active' })
        .where(eq(clientEntitlements.id, current.id));
      return {
        unitsRemaining,
        balanceCents,
        status: exhausted ? ('used' as const) : ('active' as const),
      };
    });
    if ('error' in result) {
      throw new HTTPException(409, { message: result.error });
    }
    return c.json(result);
  },
);

app.get('/crm/referrals', async (c) => {
  const db = getDb();
  const rows = await db
    .select({
      id: clientReferrals.id,
      referrerId: clientReferrals.referrerSalonClientId,
      referrerName: salonClients.name,
      referredId: clientReferrals.referredSalonClientId,
      referrerReward: clientReferrals.referrerReward,
      referredReward: clientReferrals.referredReward,
      rewardedAt: clientReferrals.rewardedAt,
      createdAt: clientReferrals.createdAt,
    })
    .from(clientReferrals)
    .innerJoin(salonClients, eq(salonClients.id, clientReferrals.referrerSalonClientId))
    .where(eq(clientReferrals.salonId, c.get('salon').id))
    .orderBy(desc(clientReferrals.createdAt));
  return c.json({ referrals: rows });
});

app.get('/promotions', async (c) => {
  const rows = await getDb().query.promotions.findMany({
    where: eq(promotions.salonId, c.get('salon').id),
    orderBy: [desc(promotions.createdAt)],
  });
  return c.json({ promotions: rows });
});

app.post('/promotions', zValidator('json', promotionSchema), async (c) => {
  const db = getDb();
  const body = c.req.valid('json');
  await assertOwnedService(c.get('salon').id, body.serviceId);
  const [promotion] = await db
    .insert(promotions)
    .values({ ...body, salonId: c.get('salon').id })
    .returning();
  return c.json({ promotion }, 201);
});

app.patch('/promotions/:id', zValidator('json', promotionFieldsSchema.partial()), async (c) => {
  const db = getDb();
  const salonId = c.get('salon').id;
  const current = await db.query.promotions.findFirst({
    where: and(eq(promotions.id, c.req.param('id')), eq(promotions.salonId, salonId)),
  });
  if (!current) throw new HTTPException(404, { message: 'Promotion not found' });
  const body = c.req.valid('json');
  const parsed = promotionSchema.safeParse({
    ...current,
    startsAtTime: current.startsAtTime?.slice(0, 5) ?? null,
    endsAtTime: current.endsAtTime?.slice(0, 5) ?? null,
    ...body,
  });
  if (!parsed.success) {
    throw new HTTPException(400, {
      message: parsed.error.issues[0]?.message ?? 'invalid_promotion',
    });
  }
  await assertOwnedService(salonId, parsed.data.serviceId);
  const [promotion] = await db
    .update(promotions)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(and(eq(promotions.id, c.req.param('id')), eq(promotions.salonId, salonId)))
    .returning();
  if (!promotion) throw new HTTPException(404, { message: 'Promotion not found' });
  return c.json({ promotion });
});

app.delete('/promotions/:id', async (c) => {
  const db = getDb();
  try {
    const [deleted] = await db
      .delete(promotions)
      .where(and(eq(promotions.id, c.req.param('id')), eq(promotions.salonId, c.get('salon').id)))
      .returning({ id: promotions.id });
    if (!deleted) throw new HTTPException(404, { message: 'Promotion not found' });
    return c.json({ deleted: true });
  } catch (error) {
    if (pgErrorCode(error) === '23503') {
      const [promotion] = await db
        .update(promotions)
        .set({ isActive: false, updatedAt: new Date() })
        .where(and(eq(promotions.id, c.req.param('id')), eq(promotions.salonId, c.get('salon').id)))
        .returning();
      return c.json({ deleted: false, promotion });
    }
    throw error;
  }
});

export const adminCrmRoutes = app;
