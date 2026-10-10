import { zValidator } from '@hono/zod-validator';
import {
  bookingItems,
  bookings,
  clientReferrals,
  clientSanctions,
  customerNotes,
  customers,
  getDb,
  inventoryMovements,
  loyaltyRedemptions,
  openingHours,
  products,
  reviews,
  salonBlocks,
  salonClients,
  salonClosures,
  salons,
  serviceComboItems,
  serviceOptions,
  serviceProductUsage,
  serviceStylists,
  services,
  stylistHours,
  stylists,
  timeBlocks,
  workers,
} from '@korttes/db';
import {
  billingInfoSchema,
  bookingMonthRange,
  dateSchema,
  hasProPlan,
  localToUtcIso,
  MINUTES_IN_DAY,
  minutesToTimeString,
  onboardingSchema,
  type ServiceConfigurationInput,
  salonSchema,
  salonUpdateSchema,
  serviceConfigurationSchema,
  serviceSchema,
  stylistSchema,
  timeStringToMinutes,
  utcToLocalDateString,
  utcToLocalMinutes,
  weeklyHoursSchema,
} from '@korttes/shared';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  sql,
} from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import {
  createBooking,
  getAgendaWorkingPeriods,
  getDayAvailability,
  pgErrorCode,
  SlotTakenError,
} from '../lib/booking.js';
import { hasImageSignature, logoExtension } from '../lib/images.js';
import { loyaltyStatus } from '../lib/loyalty.js';
import { planSummary } from '../lib/plans.js';
import { formatWhen, sendPush } from '../lib/push.js';
import { ensureReferralCode, referralCount } from '../lib/referrals.js';
import { ensureSalonClient } from '../lib/salon-client.js';
import {
  allowedStylistsForSelection,
  resolveServiceSelection,
  ServiceSelectionError,
} from '../lib/service-selection.js';
import { getSupabaseAdmin } from '../lib/supabase.js';
import { completeWaitlistForBooking, notifyWaitlistForFreedBooking } from '../lib/waitlist.js';
import { generateUid } from '../lib/worker.js';
import {
  requireAuth,
  requireSalon,
  requireSalonAccess,
  type SalonVariables,
} from '../middleware/auth.js';
import { requirePlanFeature } from '../middleware/plans.js';

function isUniqueViolation(err: unknown): boolean {
  return pgErrorCode(err) === '23505';
}

/** A salon may access CRM data only for customers who have booked that salon. */
async function findSalonCustomer(salonId: string, customerId: string) {
  const [customer] = await getDb()
    .select({
      id: customers.id,
      name: customers.name,
      email: customers.email,
      phone: customers.phone,
    })
    .from(customers)
    .innerJoin(bookings, eq(bookings.customerId, customers.id))
    .where(and(eq(customers.id, customerId), eq(bookings.salonId, salonId)))
    .limit(1);
  return customer ?? null;
}

async function persistServiceConfiguration(
  salonId: string,
  input: ServiceConfigurationInput,
  serviceId?: string,
) {
  const db = getDb();
  const kind = input.service.kind ?? 'standard';
  const componentIds = [...new Set(input.comboServiceIds ?? [])];
  const stylistIds = [...new Set(input.stylistIds ?? [])];
  if (kind === 'combo' && componentIds.length < 2) {
    throw new HTTPException(400, { message: 'combo_needs_components' });
  }
  if (kind === 'standard' && componentIds.length > 0) {
    throw new HTTPException(400, { message: 'standard_cannot_have_components' });
  }
  if (serviceId && componentIds.includes(serviceId)) {
    throw new HTTPException(400, { message: 'combo_cannot_include_itself' });
  }
  if (kind === 'combo' && input.options?.some((option) => option.kind === 'variant')) {
    throw new HTTPException(400, { message: 'combo_cannot_have_variants' });
  }
  if (
    (input.options ?? []).filter((option) => option.kind === 'variant' && option.isDefault).length >
    1
  ) {
    throw new HTTPException(400, { message: 'multiple_default_variants' });
  }

  if (serviceId) {
    const ownedService = await db.query.services.findFirst({
      where: and(eq(services.id, serviceId), eq(services.salonId, salonId)),
    });
    if (!ownedService) throw new HTTPException(404, { message: 'Service not found' });
  }
  if (serviceId && (kind === 'combo' || input.service.isActive === false)) {
    const usedByCombo = await db.query.serviceComboItems.findFirst({
      where: eq(serviceComboItems.componentServiceId, serviceId),
    });
    if (usedByCombo) {
      throw new HTTPException(409, { message: 'service_is_used_by_combo' });
    }
  }

  const [components, validStylists] = await Promise.all([
    componentIds.length
      ? db.query.services.findMany({
          where: and(
            eq(services.salonId, salonId),
            eq(services.kind, 'standard'),
            eq(services.isActive, true),
            inArray(services.id, componentIds),
          ),
        })
      : Promise.resolve([]),
    stylistIds.length
      ? db.query.stylists.findMany({
          where: and(eq(stylists.salonId, salonId), inArray(stylists.id, stylistIds)),
        })
      : Promise.resolve([]),
  ]);
  if (components.length !== componentIds.length) {
    throw new HTTPException(400, { message: 'invalid_combo_component' });
  }
  if (validStylists.length !== stylistIds.length) {
    throw new HTTPException(400, { message: 'invalid_stylist' });
  }

  const durationMinutes =
    kind === 'combo' && input.autoTotals
      ? components.reduce((sum, service) => sum + service.durationMinutes, 0)
      : input.service.durationMinutes;
  const priceCents =
    kind === 'combo' && input.autoTotals
      ? components.reduce((sum, service) => sum + service.priceCents, 0)
      : input.service.priceCents;
  if (durationMinutes < 5 || durationMinutes > 480 || durationMinutes % 5 !== 0) {
    throw new HTTPException(400, { message: 'invalid_total_duration' });
  }

  return db.transaction(async (tx) => {
    const values = {
      ...input.service,
      kind,
      durationMinutes,
      priceCents,
      salonId,
      updatedAt: new Date(),
    };
    const [service] = serviceId
      ? await tx
          .update(services)
          .set(values)
          .where(and(eq(services.id, serviceId), eq(services.salonId, salonId)))
          .returning()
      : await tx.insert(services).values(values).returning();
    if (!service) throw new HTTPException(404, { message: 'Service not found' });

    await tx.delete(serviceOptions).where(eq(serviceOptions.serviceId, service.id));
    await tx.delete(serviceComboItems).where(eq(serviceComboItems.comboServiceId, service.id));
    await tx.delete(serviceStylists).where(eq(serviceStylists.serviceId, service.id));
    if (input.options?.length) {
      await tx.insert(serviceOptions).values(
        input.options.map((option, index) => ({
          serviceId: service.id,
          kind: option.kind,
          name: option.name,
          durationMinutes: option.durationMinutes,
          priceCents: option.priceCents,
          isDefault: option.isDefault ?? false,
          isActive: option.isActive ?? true,
          sortOrder: option.sortOrder ?? index,
        })),
      );
    }
    if (componentIds.length) {
      await tx.insert(serviceComboItems).values(
        componentIds.map((componentServiceId, index) => ({
          comboServiceId: service.id,
          componentServiceId,
          sortOrder: index,
        })),
      );
    }
    if (stylistIds.length) {
      await tx
        .insert(serviceStylists)
        .values(stylistIds.map((stylistId) => ({ serviceId: service.id, stylistId })));
    }
    return service;
  });
}

const app = new Hono<{ Variables: SalonVariables }>();

app.use('*', requireAuth);

app.get('/me', (c) => {
  return c.json({ salon: c.get('salon') });
});

app.post('/salon', zValidator('json', salonSchema), async (c) => {
  if (c.get('salon')) throw new HTTPException(409, { message: 'Salon already exists' });
  const input = c.req.valid('json');
  if (input.assignmentStrategy !== undefined || input.googleReviewUrl != null)
    throw new HTTPException(402, { message: 'pro_required' });
  const db = getDb();
  try {
    const [salon] = await db
      .insert(salons)
      .values({
        ...c.req.valid('json'),
        authUserId: c.get('authUserId'),
        acceptedTermsAt: new Date(),
      })
      .returning();
    return c.json({ salon }, 201);
  } catch (err) {
    if (isUniqueViolation(err)) throw new HTTPException(409, { message: 'slug_taken' });
    throw err;
  }
});

app.post('/onboarding', zValidator('json', onboardingSchema), async (c) => {
  if (c.get('salon')) throw new HTTPException(409, { message: 'salon_already_exists' });
  const input = c.req.valid('json');
  try {
    const salon = await getDb().transaction(async (tx) => {
      const [created] = await tx
        .insert(salons)
        .values({
          ...input.salon,
          authUserId: c.get('authUserId'),
          acceptedTermsAt: new Date(),
        })
        .returning();
      if (!created) throw new Error('onboarding_insert_failed');
      await tx
        .insert(openingHours)
        .values(input.openingHours.map((day) => ({ ...day, salonId: created.id })));
      await tx.insert(stylists).values({ ...input.stylist, salonId: created.id });
      await tx.insert(services).values({ ...input.service, salonId: created.id });
      return created;
    });
    return c.json({ salon }, 201);
  } catch (err) {
    if (isUniqueViolation(err)) {
      const owned = await getDb().query.salons.findFirst({
        where: eq(salons.authUserId, c.get('authUserId')),
      });
      throw new HTTPException(409, { message: owned ? 'salon_already_exists' : 'slug_taken' });
    }
    throw err;
  }
});

// Everything below requires a provisioned salon.
app.use('*', requireSalon);
app.use('*', requireSalonAccess);
app.use('*', requirePlanFeature);

function assertStylistPlan(salon: typeof salons.$inferSelect, input: Record<string, unknown>) {
  if (
    !hasProPlan(salon) &&
    Object.keys(input).some(
      (key) =>
        !['name', 'isActive', 'sortOrder', 'notifyNewBooking', 'notifyCancellation'].includes(key),
    )
  ) {
    throw new HTTPException(402, { message: 'pro_required' });
  }
}

app.get(
  '/plan',
  zValidator(
    'query',
    z.object({
      month: z
        .string()
        .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
        .optional(),
    }),
  ),
  async (c) => {
    return c.json(await planSummary(c.get('salon'), c.req.valid('query').month));
  },
);

app.put(
  '/plan/professional',
  zValidator('json', z.object({ stylistId: z.string().uuid() })),
  async (c) => {
    const salon = c.get('salon');
    const { stylistId } = c.req.valid('json');
    const stylist = await getDb().query.stylists.findFirst({
      where: and(
        eq(stylists.id, stylistId),
        eq(stylists.salonId, salon.id),
        eq(stylists.isActive, true),
      ),
    });
    if (!stylist) throw new HTTPException(404, { message: 'Stylist not found' });
    await getDb().update(salons).set({ freeStylistId: stylistId }).where(eq(salons.id, salon.id));
    return c.json({ freeStylistId: stylistId });
  },
);

app.get('/basic-stats', async (c) => {
  const salon = c.get('salon');
  const summary = await planSummary(salon);
  const { from, to } = bookingMonthRange(summary.month, salon.timezone);
  const rows = await getDb()
    .select({ status: bookings.status, total: count() })
    .from(bookings)
    .where(
      and(eq(bookings.salonId, salon.id), gte(bookings.startsAt, from), lt(bookings.startsAt, to)),
    )
    .groupBy(bookings.status);
  return c.json({
    ...summary,
    counts: Object.fromEntries(rows.map((row) => [row.status, Number(row.total)])),
  });
});

app.patch(
  '/basic-protection',
  zValidator(
    'json',
    z.object({
      maxNoShows: z.number().int().min(1).max(10),
      sanctionMessage: z.string().trim().max(500).nullable(),
    }),
  ),
  async (c) => {
    const [salon] = await getDb()
      .update(salons)
      .set(c.req.valid('json'))
      .where(eq(salons.id, c.get('salon').id))
      .returning();
    return c.json({ salon });
  },
);

app.patch('/salon', zValidator('json', salonUpdateSchema), async (c) => {
  const db = getDb();
  const body = c.req.valid('json');
  const salon = c.get('salon');
  if (
    !hasProPlan(salon) &&
    (body.assignmentStrategy !== undefined ||
      (body.googleReviewUrl !== undefined && body.googleReviewUrl !== salon.googleReviewUrl))
  )
    throw new HTTPException(402, { message: 'pro_required' });
  try {
    const [salon] = await db
      .update(salons)
      .set(c.req.valid('json'))
      .where(eq(salons.id, c.get('salon').id))
      .returning();
    return c.json({ salon });
  } catch (err) {
    if (isUniqueViolation(err)) throw new HTTPException(409, { message: 'slug_taken' });
    throw err;
  }
});

// Logo upload → Supabase Storage (public bucket), then save the URL on the salon.
app.post('/logo', async (c) => {
  const body = await c.req.parseBody();
  const file = body.file;
  if (!(file instanceof File)) throw new HTTPException(400, { message: 'no_file' });
  const ext = logoExtension(file.type);
  if (!ext) throw new HTTPException(400, { message: 'bad_type' });
  if (file.size > 2 * 1024 * 1024) throw new HTTPException(400, { message: 'too_large' });

  const salon = c.get('salon');
  const path = `${salon.id}/logo-${Date.now()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  if (!hasImageSignature(buffer, file.type)) {
    throw new HTTPException(400, { message: 'bad_image' });
  }
  const storage = getSupabaseAdmin().storage.from('salon-logos');
  const { error } = await storage.upload(path, buffer, {
    contentType: file.type,
    upsert: true,
  });
  if (error) throw new HTTPException(500, { message: 'upload_failed' });
  const logoUrl = storage.getPublicUrl(path).data.publicUrl;

  const db = getDb();
  const [updated] = await db
    .update(salons)
    .set({ logoUrl })
    .where(eq(salons.id, salon.id))
    .returning();
  return c.json({ salon: updated });
});

// Invoicing identity (fiscal data shown on the invoice).
app.get('/billing-info', (c) => {
  const s = c.get('salon');
  return c.json({
    billingCountry: s.billingCountry,
    billingName: s.billingName,
    billingTaxId: s.billingTaxId,
    billingParish: s.billingParish,
    billingAddress: s.billingAddress,
    billingCity: s.billingCity,
    billingZip: s.billingZip,
  });
});
app.put('/billing-info', zValidator('json', billingInfoSchema), async (c) => {
  const db = getDb();
  const [salon] = await db
    .update(salons)
    .set(c.req.valid('json'))
    .where(eq(salons.id, c.get('salon').id))
    .returning();
  return c.json({ salon });
});

// Referral program: this salon's shareable code + how many free months earned.
app.get('/referral', async (c) => {
  const salonId = c.get('salon').id;
  const [code, earnedMonths] = await Promise.all([
    ensureReferralCode(salonId),
    referralCount(salonId),
  ]);
  return c.json({ code, earnedMonths });
});

app.get('/opening-hours', async (c) => {
  const db = getDb();
  const hours = await db.query.openingHours.findMany({
    where: eq(openingHours.salonId, c.get('salon').id),
    orderBy: [asc(openingHours.weekday)],
  });
  return c.json({ openingHours: hours });
});

app.put('/opening-hours', zValidator('json', weeklyHoursSchema), async (c) => {
  const db = getDb();
  const salonId = c.get('salon').id;
  const days = c.req.valid('json');
  const replaced = await db.transaction(async (tx) => {
    await tx.delete(openingHours).where(eq(openingHours.salonId, salonId));
    if (days.length === 0) return [];
    return tx
      .insert(openingHours)
      .values(days.map((d) => ({ ...d, salonId })))
      .returning();
  });
  return c.json({ openingHours: replaced });
});

app.get('/stylists', async (c) => {
  const db = getDb();
  const rows = await db.query.stylists.findMany({
    where: eq(stylists.salonId, c.get('salon').id),
    orderBy: [asc(stylists.sortOrder), asc(stylists.createdAt)],
  });
  return c.json({ stylists: rows });
});

app.post('/stylists', zValidator('json', stylistSchema), async (c) => {
  const db = getDb();
  assertStylistPlan(c.get('salon'), c.req.valid('json'));
  const [row] = await db
    .insert(stylists)
    .values({ ...c.req.valid('json'), salonId: c.get('salon').id })
    .returning();
  return c.json({ stylist: row }, 201);
});

app.patch('/stylists/:id', zValidator('json', stylistSchema.partial()), async (c) => {
  const db = getDb();
  assertStylistPlan(c.get('salon'), c.req.valid('json'));
  const [row] = await db
    .update(stylists)
    .set(c.req.valid('json'))
    .where(and(eq(stylists.id, c.req.param('id')), eq(stylists.salonId, c.get('salon').id)))
    .returning();
  if (!row) throw new HTTPException(404, { message: 'Stylist not found' });
  return c.json({ stylist: row });
});

app.delete('/stylists/:id', async (c) => {
  const db = getDb();
  const id = c.req.param('id');
  const salonId = c.get('salon').id;
  const existing = await db.query.stylists.findFirst({
    where: and(eq(stylists.id, id), eq(stylists.salonId, salonId)),
  });
  if (!existing) throw new HTTPException(404, { message: 'Stylist not found' });

  const hasBookings = await db.query.bookings.findFirst({ where: eq(bookings.stylistId, id) });
  if (hasBookings) {
    await db.update(stylists).set({ isActive: false }).where(eq(stylists.id, id));
    return c.json({ deleted: false, deactivated: true });
  }
  await db.delete(stylists).where(eq(stylists.id, id));
  return c.json({ deleted: true, deactivated: false });
});

// Per-stylist weekly hours (no rows = the stylist follows the salon's hours).
app.get('/stylists/:id/hours', async (c) => {
  const db = getDb();
  const id = c.req.param('id');
  const st = await db.query.stylists.findFirst({
    where: and(eq(stylists.id, id), eq(stylists.salonId, c.get('salon').id)),
  });
  if (!st) throw new HTTPException(404, { message: 'Stylist not found' });
  const hours = await db.query.stylistHours.findMany({
    where: eq(stylistHours.stylistId, id),
    orderBy: [asc(stylistHours.weekday)],
  });
  return c.json({ openingHours: hours });
});

app.put('/stylists/:id/hours', zValidator('json', weeklyHoursSchema), async (c) => {
  const db = getDb();
  const id = c.req.param('id');
  const st = await db.query.stylists.findFirst({
    where: and(eq(stylists.id, id), eq(stylists.salonId, c.get('salon').id)),
  });
  if (!st) throw new HTTPException(404, { message: 'Stylist not found' });
  const days = c.req.valid('json');
  const replaced = await db.transaction(async (tx) => {
    await tx.delete(stylistHours).where(eq(stylistHours.stylistId, id));
    if (days.length === 0) return [];
    return tx
      .insert(stylistHours)
      .values(days.map((d) => ({ ...d, stylistId: id })))
      .returning();
  });
  return c.json({ openingHours: replaced });
});

app.get('/services', async (c) => {
  const db = getDb();
  const salonId = c.get('salon').id;
  const rows = await db.query.services.findMany({
    where: eq(services.salonId, salonId),
    orderBy: [asc(services.sortOrder), asc(services.createdAt)],
  });
  // Attach options, combo components and staff in batches to avoid N+1 queries.
  const serviceIds = rows.map((service) => service.id);
  const [links, options, comboItems] = await Promise.all([
    serviceIds.length
      ? db
          .select({ serviceId: serviceStylists.serviceId, stylistId: serviceStylists.stylistId })
          .from(serviceStylists)
          .where(inArray(serviceStylists.serviceId, serviceIds))
      : Promise.resolve([]),
    serviceIds.length
      ? db.query.serviceOptions.findMany({
          where: inArray(serviceOptions.serviceId, serviceIds),
          orderBy: [asc(serviceOptions.sortOrder), asc(serviceOptions.createdAt)],
        })
      : Promise.resolve([]),
    serviceIds.length
      ? db
          .select({
            comboServiceId: serviceComboItems.comboServiceId,
            componentServiceId: serviceComboItems.componentServiceId,
            sortOrder: serviceComboItems.sortOrder,
          })
          .from(serviceComboItems)
          .where(inArray(serviceComboItems.comboServiceId, serviceIds))
          .orderBy(asc(serviceComboItems.sortOrder))
      : Promise.resolve([]),
  ]);
  const map = new Map<string, string[]>();
  for (const l of links) {
    const arr = map.get(l.serviceId) ?? [];
    arr.push(l.stylistId);
    map.set(l.serviceId, arr);
  }
  return c.json({
    services: rows.map((service) => ({
      ...service,
      stylistIds: map.get(service.id) ?? [],
      options: options.filter((option) => option.serviceId === service.id),
      comboServiceIds: comboItems
        .filter((item) => item.comboServiceId === service.id)
        .map((item) => item.componentServiceId),
    })),
  });
});

app.post('/services/configuration', zValidator('json', serviceConfigurationSchema), async (c) => {
  const service = await persistServiceConfiguration(c.get('salon').id, c.req.valid('json'));
  return c.json({ service }, 201);
});

app.put(
  '/services/:id/configuration',
  zValidator('json', serviceConfigurationSchema),
  async (c) => {
    const service = await persistServiceConfiguration(
      c.get('salon').id,
      c.req.valid('json'),
      c.req.param('id'),
    );
    return c.json({ service });
  },
);

app.post('/services/:id/image', async (c) => {
  const db = getDb();
  const salon = c.get('salon');
  const service = await db.query.services.findFirst({
    where: and(eq(services.id, c.req.param('id')), eq(services.salonId, salon.id)),
  });
  if (!service) throw new HTTPException(404, { message: 'Service not found' });
  const body = await c.req.parseBody();
  const file = body.file;
  if (!(file instanceof File)) throw new HTTPException(400, { message: 'no_file' });
  const ext = logoExtension(file.type);
  if (!ext) throw new HTTPException(400, { message: 'bad_type' });
  if (file.size > 3 * 1024 * 1024) throw new HTTPException(400, { message: 'too_large' });
  const buffer = Buffer.from(await file.arrayBuffer());
  if (!hasImageSignature(buffer, file.type)) {
    throw new HTTPException(400, { message: 'bad_image' });
  }
  const path = `${salon.id}/services/${service.id}-${Date.now()}.${ext}`;
  const storage = getSupabaseAdmin().storage.from('salon-logos');
  const { error } = await storage.upload(path, buffer, { contentType: file.type, upsert: true });
  if (error) throw new HTTPException(500, { message: 'upload_failed' });
  const imageUrl = storage.getPublicUrl(path).data.publicUrl;
  const [updated] = await db
    .update(services)
    .set({ imageUrl, updatedAt: new Date() })
    .where(eq(services.id, service.id))
    .returning();
  return c.json({ service: updated });
});

app.put(
  '/services/:id/stylists',
  zValidator('json', z.object({ stylistIds: z.array(z.string().uuid()) })),
  async (c) => {
    const db = getDb();
    const salonId = c.get('salon').id;
    const serviceId = c.req.param('id');
    const svc = await db.query.services.findFirst({
      where: and(eq(services.id, serviceId), eq(services.salonId, salonId)),
    });
    if (!svc) throw new HTTPException(404, { message: 'Service not found' });

    const requested = [...new Set(c.req.valid('json').stylistIds)];
    const valid = requested.length
      ? await db
          .select({ id: stylists.id })
          .from(stylists)
          .where(and(eq(stylists.salonId, salonId), inArray(stylists.id, requested)))
      : [];
    const validIds = valid.map((v) => v.id);
    if (validIds.length !== requested.length) {
      throw new HTTPException(400, { message: 'invalid_stylist' });
    }

    await db.transaction(async (tx) => {
      await tx.delete(serviceStylists).where(eq(serviceStylists.serviceId, serviceId));
      if (validIds.length) {
        await tx
          .insert(serviceStylists)
          .values(validIds.map((stylistId) => ({ serviceId, stylistId })));
      }
    });
    return c.json({ ok: true });
  },
);

app.post('/services', zValidator('json', serviceSchema), async (c) => {
  const db = getDb();
  const input = c.req.valid('json');
  if (input.kind === 'combo') {
    throw new HTTPException(400, { message: 'use_service_configuration' });
  }
  const [row] = await db
    .insert(services)
    .values({ ...input, salonId: c.get('salon').id })
    .returning();
  return c.json({ service: row }, 201);
});

app.patch('/services/:id', zValidator('json', serviceSchema.partial()), async (c) => {
  const db = getDb();
  const body = c.req.valid('json');
  if (body.kind !== undefined) {
    throw new HTTPException(400, { message: 'use_service_configuration' });
  }
  const existing = await db.query.services.findFirst({
    where: and(eq(services.id, c.req.param('id')), eq(services.salonId, c.get('salon').id)),
  });
  if (!existing) throw new HTTPException(404, { message: 'Service not found' });
  if (body.isActive === false) {
    const usedByCombo = await db.query.serviceComboItems.findFirst({
      where: eq(serviceComboItems.componentServiceId, existing.id),
    });
    if (usedByCombo) {
      throw new HTTPException(409, { message: 'service_is_used_by_combo' });
    }
  }
  const [row] = await db
    .update(services)
    .set({ ...body, updatedAt: new Date() })
    .where(and(eq(services.id, existing.id), eq(services.salonId, c.get('salon').id)))
    .returning();
  if (!row) throw new HTTPException(409, { message: 'service_update_conflict' });
  return c.json({ service: row });
});

app.delete('/services/:id', async (c) => {
  const db = getDb();
  const id = c.req.param('id');
  const salonId = c.get('salon').id;
  const existing = await db.query.services.findFirst({
    where: and(eq(services.id, id), eq(services.salonId, salonId)),
  });
  if (!existing) throw new HTTPException(404, { message: 'Service not found' });

  const hasBookings = await db.query.bookings.findFirst({ where: eq(bookings.serviceId, id) });
  const usedByCombo = await db.query.serviceComboItems.findFirst({
    where: eq(serviceComboItems.componentServiceId, id),
  });
  if (usedByCombo) {
    throw new HTTPException(409, { message: 'service_is_used_by_combo' });
  }
  if (hasBookings) {
    await db.update(services).set({ isActive: false }).where(eq(services.id, id));
    return c.json({ deleted: false, deactivated: true });
  }
  await db.delete(services).where(eq(services.id, id));
  return c.json({ deleted: true, deactivated: false });
});

// Core agenda operations remain available on Free. Advanced routes are gated
// centrally by requirePlanFeature, independently from the web panel.
app.use('*', requireSalonAccess);

app.get(
  '/booking-availability',
  zValidator(
    'query',
    z.object({
      date: dateSchema,
      serviceId: z.string().uuid(),
      stylistId: z.string().uuid(),
      optionIds: z
        .string()
        .optional()
        .transform((value) => (value ? value.split(',') : []))
        .pipe(z.array(z.string().uuid())),
    }),
  ),
  async (c) => {
    const salon = c.get('salon');
    const query = c.req.valid('query');
    if (query.date < utcToLocalDateString(new Date(), salon.timezone)) return c.json({ slots: [] });
    const service = await getDb().query.services.findFirst({
      where: and(eq(services.id, query.serviceId), eq(services.salonId, salon.id)),
    });
    if (!service) throw new HTTPException(404, { message: 'Service not found' });
    try {
      const selection = await resolveServiceSelection({
        salonId: salon.id,
        service,
        optionIds: query.optionIds,
      });
      const allowedStylistIds = await allowedStylistsForSelection(selection.assignmentServiceIds);
      const slots = await getDayAvailability(salon, service, query.date, query.stylistId, {
        durationMinutes: selection.durationMinutes,
        allowedStylistIds,
        leadTimeMinutes: 0,
      });
      return c.json({ slots });
    } catch (err) {
      if (err instanceof ServiceSelectionError)
        throw new HTTPException(400, { message: err.message });
      throw err;
    }
  },
);

app.get('/bookings', zValidator('query', z.object({ date: dateSchema })), async (c) => {
  const db = getDb();
  const salon = c.get('salon');
  const { date } = c.req.valid('query');
  const from = new Date(localToUtcIso(date, 0, salon.timezone));
  const to = new Date(localToUtcIso(date, MINUTES_IN_DAY, salon.timezone));

  const rows = await db
    .select({
      id: bookings.id,
      startsAt: bookings.startsAt,
      endsAt: bookings.endsAt,
      status: bookings.status,
      source: bookings.source,
      confirmationStatus: bookings.confirmationStatus,
      customerName: bookings.customerName,
      customerPhone: bookings.customerPhone,
      salonClientId: bookings.salonClientId,
      stylistId: bookings.stylistId,
      stylistName: stylists.name,
      serviceName: bookings.serviceNameSnapshot,
      priceCents: bookings.priceCentsSnapshot,
    })
    .from(bookings)
    .innerJoin(stylists, eq(bookings.stylistId, stylists.id))
    .innerJoin(services, eq(bookings.serviceId, services.id))
    .where(
      and(eq(bookings.salonId, salon.id), gte(bookings.startsAt, from), lt(bookings.startsAt, to)),
    )
    .orderBy(asc(bookings.startsAt));

  const workingPeriods = await getAgendaWorkingPeriods(salon, date);
  return c.json({ date, bookings: rows, workingPeriods });
});

// Booking counts per day for the month calendar.
app.get(
  '/bookings/month',
  zValidator('query', z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) })),
  async (c) => {
    const db = getDb();
    const salon = c.get('salon');
    const { month } = c.req.valid('query');
    const [y, m] = month.split('-').map(Number);
    const next =
      (m ?? 1) === 12 ? `${(y ?? 0) + 1}-01` : `${y}-${String((m ?? 1) + 1).padStart(2, '0')}`;
    const from = new Date(localToUtcIso(`${month}-01`, 0, salon.timezone));
    const to = new Date(localToUtcIso(`${next}-01`, 0, salon.timezone));
    const rows = await db
      .select({ startsAt: bookings.startsAt, status: bookings.status })
      .from(bookings)
      .where(
        and(
          eq(bookings.salonId, salon.id),
          gte(bookings.startsAt, from),
          lt(bookings.startsAt, to),
        ),
      );
    const counts = new Map<string, number>();
    for (const r of rows) {
      if (r.status === 'cancelled') continue;
      const d = utcToLocalDateString(r.startsAt, salon.timezone);
      counts.set(d, (counts.get(d) ?? 0) + 1);
    }
    return c.json({ days: [...counts.entries()].map(([date, count]) => ({ date, count })) });
  },
);

// Owner-created booking (walk-in / phone). A local CRM contact is always kept,
// while a Korttes customer account remains optional.
const timeRe = /^([01]\d|2[0-3]):[0-5]\d$/;
app.post(
  '/bookings',
  zValidator(
    'json',
    z
      .object({
        serviceId: z.string().uuid(),
        optionIds: z.array(z.string().uuid()).max(20).optional(),
        stylistId: z.string().uuid().optional(),
        mode: z.enum(['custom', 'now', 'next']).default('custom'),
        date: dateSchema.optional(),
        time: z.string().regex(timeRe).optional(),
        salonClientId: z.string().uuid().optional(),
        customerName: z.string().trim().min(1).max(80).optional(),
        customerPhone: z.string().trim().min(3).max(32).nullable().optional(),
        customerEmail: z.string().trim().email().max(120).nullable().optional(),
        source: z.enum(['phone', 'walk_in', 'admin']).default('walk_in'),
        intakeResponse: z.string().trim().max(1200).nullable().optional(),
      })
      .refine((value) => value.mode !== 'custom' || (value.date && value.time), {
        path: ['time'],
        message: 'date_and_time_required',
      })
      .refine((value) => value.salonClientId || value.customerName, {
        path: ['customerName'],
        message: 'customer_required',
      }),
  ),
  async (c) => {
    const db = getDb();
    const salon = c.get('salon');
    const body = c.req.valid('json');
    let date = body.date ?? utcToLocalDateString(new Date(), salon.timezone);
    if (date < utcToLocalDateString(new Date(), salon.timezone)) {
      throw new HTTPException(400, { message: 'date_in_past' });
    }
    const service = await db.query.services.findFirst({
      where: and(eq(services.id, body.serviceId), eq(services.salonId, salon.id)),
    });
    if (!service) throw new HTTPException(404, { message: 'Service not found' });
    try {
      const baseSelection = await resolveServiceSelection({
        salonId: salon.id,
        service,
        optionIds: body.optionIds,
      });
      const allowedStylistIds = await allowedStylistsForSelection(
        baseSelection.assignmentServiceIds,
      );
      if (allowedStylistIds?.size === 0) {
        throw new HTTPException(409, { message: 'no_combo_stylist' });
      }
      if (body.stylistId && allowedStylistIds !== null && !allowedStylistIds.has(body.stylistId)) {
        throw new HTTPException(400, { message: 'stylist_not_allowed' });
      }

      let time = body.time;
      if (body.mode !== 'custom') {
        date = utcToLocalDateString(new Date(), salon.timezone);
        const nowMinutes = utcToLocalMinutes(new Date(), salon.timezone);
        const rounded =
          Math.ceil(nowMinutes / salon.slotGranularityMinutes) * salon.slotGranularityMinutes;
        const slots = await getDayAvailability(salon, service, date, body.stylistId, {
          durationMinutes: baseSelection.durationMinutes,
          allowedStylistIds,
          leadTimeMinutes: 0,
        });
        const chosen =
          body.mode === 'now'
            ? slots.find((slot) => slot.time === minutesToTimeString(rounded))
            : slots.find((slot) => timeStringToMinutes(slot.time) >= rounded);
        if (!chosen) throw new HTTPException(409, { message: 'no_walk_in_slot' });
        time = chosen.time;
      }
      if (!time) throw new HTTPException(400, { message: 'time_required' });

      const selection = await resolveServiceSelection({
        salonId: salon.id,
        service,
        optionIds: body.optionIds,
        appointment: { date, time, timezone: salon.timezone },
      });
      const existingClient = body.salonClientId
        ? await db.query.salonClients.findFirst({
            where: and(eq(salonClients.id, body.salonClientId), eq(salonClients.salonId, salon.id)),
          })
        : null;
      if (body.salonClientId && !existingClient) {
        throw new HTTPException(404, { message: 'Client not found' });
      }
      const customerName = body.customerName ?? existingClient?.name ?? 'Cliente';
      const salonClient = await ensureSalonClient({
        salonId: salon.id,
        customerId: existingClient?.customerId ?? null,
        name: customerName,
        phone: body.customerPhone ?? existingClient?.phone ?? null,
        email: body.customerEmail ?? existingClient?.email ?? null,
        source: body.source === 'admin' ? 'manual' : body.source,
      });
      const booking = await createBooking({
        salon,
        service,
        dateStr: date,
        time,
        stylistId: body.stylistId ?? null,
        customerName,
        customerPhone: body.customerPhone ?? salonClient.phone,
        customerEmail: body.customerEmail ?? salonClient.email,
        customerLang: 'es',
        customerId: salonClient.customerId,
        salonClientId: salonClient.id,
        source: body.source,
        selection,
        allowedStylistIds,
        intakeResponse: body.intakeResponse,
        confirmationRequired: false,
        leadTimeMinutes: 0,
      });
      await completeWaitlistForBooking(booking);
      return c.json({ booking }, 201);
    } catch (err) {
      if (err instanceof SlotTakenError) throw new HTTPException(409, { message: 'slot_taken' });
      if (err instanceof ServiceSelectionError) {
        throw new HTTPException(400, { message: err.message });
      }
      throw err;
    }
  },
);

// Reschedule a booking to a new time/stylist (same service & duration).
app.patch(
  '/bookings/:id',
  zValidator(
    'json',
    z.object({ date: dateSchema, time: z.string().regex(timeRe), stylistId: z.string().uuid() }),
  ),
  async (c) => {
    const db = getDb();
    const salon = c.get('salon');
    const existing = await db.query.bookings.findFirst({
      where: and(eq(bookings.id, c.req.param('id')), eq(bookings.salonId, salon.id)),
    });
    if (!existing) throw new HTTPException(404, { message: 'Booking not found' });
    if (existing.status !== 'confirmed') {
      throw new HTTPException(409, { message: 'booking_not_confirmed' });
    }
    const service = await db.query.services.findFirst({
      where: and(eq(services.id, existing.serviceId), eq(services.salonId, salon.id)),
    });
    if (!service) throw new HTTPException(404, { message: 'Service not found' });
    const body = c.req.valid('json');
    const stylist = await db.query.stylists.findFirst({
      where: and(
        eq(stylists.id, body.stylistId),
        eq(stylists.salonId, salon.id),
        eq(stylists.isActive, true),
      ),
    });
    if (!stylist) throw new HTTPException(404, { message: 'Stylist not found' });
    const today = utcToLocalDateString(new Date(), salon.timezone);
    if (body.date < today) throw new HTTPException(400, { message: 'date_in_past' });

    // Reuse the same source of truth as public booking. Excluding the current
    // row lets a booking remain at its existing time while every other booking,
    // closure, break, time block and service assignment is still enforced.
    const itemRows = await db.query.bookingItems.findMany({
      where: eq(bookingItems.bookingId, existing.id),
    });
    const assignmentServiceIds = [
      service.id,
      ...itemRows
        .filter((item) => item.kind === 'combo_component' && item.serviceId)
        .map((item) => item.serviceId as string),
    ];
    const allowedStylistIds = await allowedStylistsForSelection(assignmentServiceIds);
    const durationMinutes = existing.durationMinutesSnapshot || service.durationMinutes;
    const slots = await getDayAvailability(salon, service, body.date, body.stylistId, {
      excludeBookingId: existing.id,
      durationMinutes,
      allowedStylistIds,
      leadTimeMinutes: 0,
    });
    if (!slots.some((slot) => slot.time === body.time)) {
      throw new HTTPException(409, { message: 'slot_taken' });
    }

    const [h, m] = body.time.split(':').map(Number);
    const startMin = (h ?? 0) * 60 + (m ?? 0);
    const startsAt = new Date(localToUtcIso(body.date, startMin, salon.timezone));
    const endsAt = new Date(localToUtcIso(body.date, startMin + durationMinutes, salon.timezone));
    try {
      const [updated] = await db
        .update(bookings)
        .set({
          startsAt,
          endsAt,
          stylistId: body.stylistId,
          reminderSentAt: null,
          reminderStatus: 'pending',
          reminderAttempts: 0,
          reminderNextAttemptAt: null,
          reminderClaimedAt: null,
          reminderLastError: null,
        })
        .where(
          and(
            eq(bookings.id, existing.id),
            eq(bookings.salonId, salon.id),
            eq(bookings.status, 'confirmed'),
          ),
        )
        .returning();
      if (!updated) throw new HTTPException(409, { message: 'booking_not_confirmed' });
      await completeWaitlistForBooking(updated);
      void notifyWaitlistForFreedBooking(existing).catch((error) =>
        console.error('[waitlist] salon reschedule', error),
      );
      return c.json({ booking: updated });
    } catch (err) {
      if (pgErrorCode(err) === '23P01') throw new HTTPException(409, { message: 'slot_taken' });
      throw err;
    }
  },
);

// ── Agenda time blocks (one-off; recurring breaks live in per-stylist hours) ──
app.get('/time-blocks', zValidator('query', z.object({ date: dateSchema })), async (c) => {
  const db = getDb();
  const salon = c.get('salon');
  const { date } = c.req.valid('query');
  const from = new Date(localToUtcIso(date, 0, salon.timezone));
  const to = new Date(localToUtcIso(date, MINUTES_IN_DAY, salon.timezone));
  const rows = await db
    .select({
      id: timeBlocks.id,
      stylistId: timeBlocks.stylistId,
      stylistName: stylists.name,
      startsAt: timeBlocks.startsAt,
      endsAt: timeBlocks.endsAt,
      reason: timeBlocks.reason,
    })
    .from(timeBlocks)
    .leftJoin(stylists, eq(timeBlocks.stylistId, stylists.id))
    .where(
      and(
        eq(timeBlocks.salonId, salon.id),
        lt(timeBlocks.startsAt, to),
        gt(timeBlocks.endsAt, from),
      ),
    )
    .orderBy(asc(timeBlocks.startsAt));
  return c.json({ blocks: rows });
});

app.post(
  '/time-blocks',
  zValidator(
    'json',
    z.object({
      stylistId: z.string().uuid().optional(),
      date: dateSchema,
      startTime: z.string().regex(timeRe),
      endTime: z.string().regex(timeRe),
      reason: z.string().trim().max(80).optional().nullable(),
    }),
  ),
  async (c) => {
    const db = getDb();
    const salon = c.get('salon');
    const body = c.req.valid('json');
    if (body.date < utcToLocalDateString(new Date(), salon.timezone)) {
      throw new HTTPException(400, { message: 'date_in_past' });
    }
    if (body.stylistId) {
      const stylist = await db.query.stylists.findFirst({
        where: and(eq(stylists.id, body.stylistId), eq(stylists.salonId, salon.id)),
      });
      if (!stylist) throw new HTTPException(404, { message: 'Stylist not found' });
    }
    const toMin = (t: string) => {
      const [h, m] = t.split(':').map(Number);
      return (h ?? 0) * 60 + (m ?? 0);
    };
    const startMin = toMin(body.startTime);
    const endMin = toMin(body.endTime);
    if (endMin <= startMin) throw new HTTPException(400, { message: 'bad_range' });
    const startsAt = new Date(localToUtcIso(body.date, startMin, salon.timezone));
    const endsAt = new Date(localToUtcIso(body.date, endMin, salon.timezone));
    // Don't block over an existing appointment — ask to move/cancel it first.
    const overlap = await db.query.bookings.findFirst({
      where: and(
        eq(bookings.salonId, salon.id),
        inArray(bookings.status, ['confirmed', 'completed']),
        lt(bookings.startsAt, endsAt),
        gt(bookings.endsAt, startsAt),
        body.stylistId ? eq(bookings.stylistId, body.stylistId) : undefined,
      ),
    });
    if (overlap) throw new HTTPException(409, { message: 'has_bookings' });
    const [created] = await db
      .insert(timeBlocks)
      .values({
        salonId: salon.id,
        stylistId: body.stylistId ?? null,
        startsAt,
        endsAt,
        reason: body.reason?.trim() || null,
      })
      .returning();
    return c.json({ block: created }, 201);
  },
);

app.delete('/time-blocks/:id', async (c) => {
  const db = getDb();
  const [deleted] = await db
    .delete(timeBlocks)
    .where(and(eq(timeBlocks.id, c.req.param('id')), eq(timeBlocks.salonId, c.get('salon').id)))
    .returning({ id: timeBlocks.id });
  if (!deleted) throw new HTTPException(404, { message: 'Block not found' });
  return c.json({ deleted: true });
});

app.post('/bookings/:id/cancel', async (c) => {
  const db = getDb();
  const [row] = await db
    .update(bookings)
    .set({
      status: 'cancelled',
      cancelledBy: 'salon',
      cancelledAt: new Date(),
      reminderStatus: 'cancelled',
      reminderClaimedAt: null,
      reminderNextAttemptAt: null,
    })
    .where(
      and(
        eq(bookings.id, c.req.param('id')),
        eq(bookings.salonId, c.get('salon').id),
        eq(bookings.status, 'confirmed'),
      ),
    )
    .returning();
  if (!row) {
    const existing = await db.query.bookings.findFirst({
      where: and(eq(bookings.id, c.req.param('id')), eq(bookings.salonId, c.get('salon').id)),
    });
    if (existing) throw new HTTPException(409, { message: 'booking_not_confirmed' });
    throw new HTTPException(404, { message: 'Booking not found' });
  }
  void notifyWaitlistForFreedBooking(row).catch((error) =>
    console.error('[waitlist] salon cancellation', error),
  );

  // Let the customer know their booking was cancelled by the salon.
  if (row.customerId) {
    void (async () => {
      const customer = await db.query.customers.findFirst({
        where: eq(customers.id, row.customerId as string),
      });
      if (customer) {
        const salon = c.get('salon');
        await sendPush(customer.authUserId, {
          title: 'Cita cancelada',
          body: `${salon.name}\n${formatWhen(row.startsAt, salon.timezone)} · cancelada por el salón`,
          url: '/mis-reservas',
        });
      }
    })().catch((err) => console.error('[push] salon cancel', err));
  }

  return c.json({ booking: row });
});

// Mark/unmark a booking as a no-show (the customer didn't turn up). Only past,
// non-cancelled bookings can be flagged; unflagging restores 'confirmed'.
app.post(
  '/bookings/:id/no-show',
  zValidator('json', z.object({ value: z.boolean() })),
  async (c) => {
    const db = getDb();
    const salon = c.get('salon');
    const { value } = c.req.valid('json');
    const existing = await db.query.bookings.findFirst({
      where: and(eq(bookings.id, c.req.param('id')), eq(bookings.salonId, salon.id)),
    });
    if (!existing) throw new HTTPException(404, { message: 'Booking not found' });
    if (existing.status === 'cancelled') {
      throw new HTTPException(400, { message: 'Booking is cancelled' });
    }
    if (!['confirmed', 'no_show'].includes(existing.status)) {
      throw new HTTPException(409, { message: 'booking_status_cannot_change_no_show' });
    }
    if (value && existing.startsAt.getTime() > Date.now()) {
      throw new HTTPException(400, { message: 'Booking has not started yet' });
    }
    if ((value && existing.status === 'no_show') || (!value && existing.status === 'confirmed')) {
      return c.json({ booking: existing });
    }
    const [row] = await db
      .update(bookings)
      .set({
        status: value ? 'no_show' : 'confirmed',
        ...(value
          ? {
              reminderStatus: 'cancelled',
              reminderClaimedAt: null,
              reminderNextAttemptAt: null,
            }
          : {}),
      })
      .where(and(eq(bookings.id, existing.id), eq(bookings.status, existing.status)))
      .returning();
    if (!row) throw new HTTPException(409, { message: 'booking_status_changed' });

    // Keep an explainable sanction history and auto-block after the configured
    // threshold. Local walk-in contacts are protected even without an account.
    if (value && existing.salonClientId) {
      await db.insert(clientSanctions).values({
        salonId: salon.id,
        salonClientId: existing.salonClientId,
        bookingId: existing.id,
        action: 'warning',
        reason: 'no_show',
        actor: 'salon',
      });
    }
    if (value && salon.maxNoShows != null && (existing.salonClientId || existing.customerId)) {
      const [agg] = await db
        .select({ n: count() })
        .from(bookings)
        .where(
          and(
            eq(bookings.salonId, salon.id),
            existing.salonClientId
              ? eq(bookings.salonClientId, existing.salonClientId)
              : existing.customerId
                ? eq(bookings.customerId, existing.customerId)
                : undefined,
            eq(bookings.status, 'no_show'),
          ),
        );
      if ((agg?.n ?? 0) >= salon.maxNoShows) {
        if (existing.customerId) {
          await db
            .insert(salonBlocks)
            .values({ salonId: salon.id, customerId: existing.customerId })
            .onConflictDoNothing();
        }
        if (existing.salonClientId) {
          const latest = await db.query.clientSanctions.findFirst({
            where: and(
              eq(clientSanctions.salonId, salon.id),
              eq(clientSanctions.salonClientId, existing.salonClientId),
              inArray(clientSanctions.action, ['blocked', 'unblocked']),
            ),
            orderBy: [desc(clientSanctions.createdAt)],
          });
          if (latest?.action !== 'blocked') {
            await db.insert(clientSanctions).values({
              salonId: salon.id,
              salonClientId: existing.salonClientId,
              bookingId: existing.id,
              action: 'blocked',
              reason: 'max_no_shows_reached',
              actor: 'system',
            });
          }
        }
      }
    }
    return c.json({ booking: row });
  },
);

app.post(
  '/bookings/:id/complete',
  zValidator(
    'json',
    z.object({
      paymentState: z.enum(['unpaid', 'partial', 'paid', 'refunded']).default('unpaid'),
      paymentMethod: z
        .enum(['cash', 'card', 'transfer', 'bizum', 'other', 'pack', 'gift_card'])
        .nullable()
        .optional(),
      amountPaidCents: z.number().int().min(0).max(1_000_000).optional(),
      tipCents: z.number().int().min(0).max(1_000_000).default(0),
      invoiceNumber: z.string().trim().max(50).nullable().optional(),
    }),
  ),
  async (c) => {
    const db = getDb();
    const salon = c.get('salon');
    const existing = await db.query.bookings.findFirst({
      where: and(eq(bookings.id, c.req.param('id')), eq(bookings.salonId, salon.id)),
    });
    if (!existing) throw new HTTPException(404, { message: 'Booking not found' });
    if (existing.status !== 'confirmed') {
      throw new HTTPException(409, { message: 'booking_cannot_be_completed' });
    }
    if (existing.startsAt > new Date()) {
      throw new HTTPException(400, { message: 'booking_has_not_started' });
    }
    const body = c.req.valid('json');
    const amountPaidCents =
      body.amountPaidCents ??
      (body.paymentState === 'paid' ? existing.priceCentsSnapshot : existing.amountPaidCents);

    const serviceIds = [existing.serviceId];
    const itemRows = await db.query.bookingItems.findMany({
      where: eq(bookingItems.bookingId, existing.id),
    });
    for (const item of itemRows) {
      if (item.kind === 'combo_component' && item.serviceId) serviceIds.push(item.serviceId);
    }
    const productUsage = hasProPlan(salon)
      ? await db
          .select({
            productId: serviceProductUsage.productId,
            quantity: serviceProductUsage.quantity,
          })
          .from(serviceProductUsage)
          .where(inArray(serviceProductUsage.serviceId, [...new Set(serviceIds)]))
      : [];

    const completed = await db.transaction(async (tx) => {
      const [booking] = await tx
        .update(bookings)
        .set({
          status: 'completed',
          completedAt: new Date(),
          paymentState: body.paymentState,
          paymentMethod: body.paymentMethod ?? null,
          amountPaidCents,
          tipCents: body.tipCents,
          invoiceNumber: body.invoiceNumber ?? null,
          reminderStatus: 'cancelled',
          reminderClaimedAt: null,
          reminderNextAttemptAt: null,
        })
        .where(and(eq(bookings.id, existing.id), eq(bookings.status, existing.status)))
        .returning();
      if (!booking) throw new HTTPException(409, { message: 'booking_cannot_be_completed' });

      if (existing.status !== 'completed') {
        for (const usage of productUsage) {
          await tx
            .update(products)
            .set({
              stockQuantity: sql`GREATEST(0, ${products.stockQuantity} - ${usage.quantity})`,
              updatedAt: new Date(),
            })
            .where(and(eq(products.id, usage.productId), eq(products.salonId, salon.id)));
          await tx.insert(inventoryMovements).values({
            salonId: salon.id,
            productId: usage.productId,
            bookingId: existing.id,
            kind: 'service_usage',
            quantityDelta: -usage.quantity,
            note: `Reserva ${existing.id}`,
          });
        }
        if (existing.salonClientId && hasProPlan(salon)) {
          await tx
            .update(clientReferrals)
            .set({ rewardedAt: new Date() })
            .where(
              and(
                eq(clientReferrals.salonId, salon.id),
                eq(clientReferrals.referredSalonClientId, existing.salonClientId),
                isNull(clientReferrals.rewardedAt),
              ),
            );
        }
      }
      return booking;
    });
    return c.json({ booking: completed });
  },
);

// Owner dashboard: aggregate the salon's bookings into the stats screen. At MVP
// scale (one salon, hundreds of bookings) we pull all rows and reduce in JS —
// simpler and correct; revisit with SQL aggregates if a salon grows huge.
app.get('/stats', async (c) => {
  const db = getDb();
  const salon = c.get('salon');
  const tz = salon.timezone;
  const now = Date.now();

  const rows = await db
    .select({
      startsAt: bookings.startsAt,
      status: bookings.status,
      stylistId: bookings.stylistId,
      stylistName: stylists.name,
      priceCents: bookings.priceCentsSnapshot,
      customerId: bookings.customerId,
      customerPhone: bookings.customerPhone,
    })
    .from(bookings)
    .innerJoin(services, eq(bookings.serviceId, services.id))
    .innerJoin(stylists, eq(bookings.stylistId, stylists.id))
    .where(eq(bookings.salonId, salon.id));

  // Local hour-of-day (salon timezone) for the "peak hours" distribution.
  const hourFmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    hour: '2-digit',
    hour12: false,
  });

  const todayLocal = utcToLocalDateString(new Date(), tz);
  const month = todayLocal.slice(0, 7);
  const year = todayLocal.slice(0, 4);
  const [monStr, sunStr] = weekRange(todayLocal);
  const last6 = lastMonths(month, 6);

  const today = { revenueCents: 0, bookings: 0 };
  const week = { booked: 0, done: 0 };
  const last30 = { cancelled: 0, noShows: 0 };
  const monthlyMap = new Map<string, number>(last6.map((m) => [m, 0]));
  const byStylistMap = new Map<string, { name: string; booked: number; done: number }>();
  const ytd = { revenueCents: 0, done: 0, cancelled: 0 };
  const all = { revenueCents: 0, done: 0, cancelled: 0 };
  const hourCounts = new Map<number, number>(); // local hour → non-cancelled bookings
  const clientCounts = new Map<string, number>(); // client → non-cancelled booking count

  for (const r of rows) {
    const ts = r.startsAt.getTime();
    const local = utcToLocalDateString(r.startsAt, tz);
    const isPast = ts < now;
    // Legacy rows were never explicitly completed; count past confirmed rows
    // until salons adopt the new completion action.
    const done = r.status === 'completed' || (r.status === 'confirmed' && isPast);
    const cancelled = r.status === 'cancelled';
    const noShow = r.status === 'no_show';
    const booked = !cancelled; // on the agenda (not cancelled)

    // all-time + YTD totals
    if (done) all.done++;
    if (done) all.revenueCents += r.priceCents;
    if (cancelled) all.cancelled++;
    if (local.slice(0, 4) === year) {
      if (done) {
        ytd.done++;
        ytd.revenueCents += r.priceCents;
      }
      if (cancelled) ytd.cancelled++;
    }

    // today
    if (local === todayLocal) {
      if (booked) today.bookings++;
      if (done) today.revenueCents += r.priceCents;
    }
    // current calendar week (Mon–Sun)
    if (local >= monStr && local <= sunStr) {
      if (booked) week.booked++;
      if (done) week.done++;
    }
    // rolling last 30 days
    if (ts >= now - 30 * 86_400_000 && ts <= now) {
      if (cancelled) last30.cancelled++;
      if (noShow) last30.noShows++;
    }
    // monthly revenue (done) for the last 6 months
    const m = local.slice(0, 7);
    if (done && monthlyMap.has(m)) monthlyMap.set(m, (monthlyMap.get(m) ?? 0) + r.priceCents);
    // per-stylist this month
    if (local.slice(0, 7) === month) {
      const cur = byStylistMap.get(r.stylistId) ?? { name: r.stylistName, booked: 0, done: 0 };
      if (booked) cur.booked++;
      if (done) cur.done++;
      byStylistMap.set(r.stylistId, cur);
    }

    // peak hours + new/returning clients (over non-cancelled bookings)
    if (booked) {
      const h = Number(hourFmt.format(r.startsAt));
      hourCounts.set(h, (hourCounts.get(h) ?? 0) + 1);
      const clientKey = r.customerId ?? `phone:${r.customerPhone}`;
      clientCounts.set(clientKey, (clientCounts.get(clientKey) ?? 0) + 1);
    }
  }

  // Peak hours across the salon's operating window (8–21h), zero-filled.
  const peakHours = Array.from({ length: 14 }, (_, i) => i + 8).map((hour) => ({
    hour,
    count: hourCounts.get(hour) ?? 0,
  }));
  let returningClients = 0;
  let newClients = 0;
  for (const n of clientCounts.values()) {
    if (n > 1) returningClients++;
    else newClients++;
  }

  const dueLast30 = last30.noShows + last30.cancelled;
  return c.json({
    today,
    week,
    last30: {
      ...last30,
      noShowRate: dueLast30 > 0 ? Math.round((last30.noShows / dueLast30) * 100) : 0,
    },
    monthly: last6.map((m) => ({ month: m, revenueCents: monthlyMap.get(m) ?? 0 })),
    byStylist: [...byStylistMap.values()].sort((a, b) => b.done - a.done),
    totals: { ytd, all },
    avgTicketCents: ytd.done > 0 ? Math.round(ytd.revenueCents / ytd.done) : 0,
    peakHours,
    clients: { returning: returningClients, new: newClients },
  });
});

// ── Protection (anti-abuse) settings + block list ───────────────────────────
const protectionSchema = z.object({
  maxNoShows: z.number().int().min(1).nullable(),
  maxActiveBookings: z.number().int().min(1).nullable(),
  allowSameDay: z.boolean(),
  minCancellationHours: z.number().int().min(0).max(168),
  allowCustomerReschedule: z.boolean(),
  sanctionMessage: z.string().max(280).nullable(),
  newClientRequiresConfirmation: z.boolean(),
  regularClientRequiresConfirmation: z.boolean(),
  riskClientRequiresConfirmation: z.boolean(),
  confirmationWindowHours: z.number().int().min(1).max(168),
  autoReleaseUnconfirmed: z.boolean(),
});

app.get('/protection', (c) => {
  const s = c.get('salon');
  return c.json({
    maxNoShows: s.maxNoShows,
    maxActiveBookings: s.maxActiveBookings,
    allowSameDay: s.allowSameDay,
    minCancellationHours: s.minCancellationHours,
    allowCustomerReschedule: s.allowCustomerReschedule,
    sanctionMessage: s.sanctionMessage,
    newClientRequiresConfirmation: s.newClientRequiresConfirmation,
    regularClientRequiresConfirmation: s.regularClientRequiresConfirmation,
    riskClientRequiresConfirmation: s.riskClientRequiresConfirmation,
    confirmationWindowHours: s.confirmationWindowHours,
    autoReleaseUnconfirmed: s.autoReleaseUnconfirmed,
  });
});

app.patch('/protection', zValidator('json', protectionSchema), async (c) => {
  const db = getDb();
  await db
    .update(salons)
    .set(c.req.valid('json'))
    .where(eq(salons.id, c.get('salon').id));
  return c.json({ ok: true });
});

app.get('/blocks', async (c) => {
  const db = getDb();
  const rows = await db
    .select({
      customerId: salonBlocks.customerId,
      name: customers.name,
      email: customers.email,
      phone: customers.phone,
      createdAt: salonBlocks.createdAt,
    })
    .from(salonBlocks)
    .innerJoin(customers, eq(salonBlocks.customerId, customers.id))
    .where(eq(salonBlocks.salonId, c.get('salon').id))
    .orderBy(desc(salonBlocks.createdAt));
  return c.json({ blocks: rows });
});

app.delete('/blocks/:customerId', async (c) => {
  const db = getDb();
  await db
    .delete(salonBlocks)
    .where(
      and(
        eq(salonBlocks.salonId, c.get('salon').id),
        eq(salonBlocks.customerId, c.req.param('customerId')),
      ),
    );
  return c.json({ ok: true });
});

app.post('/blocks', zValidator('json', z.object({ customerId: z.string().uuid() })), async (c) => {
  const db = getDb();
  const salonId = c.get('salon').id;
  const customerId = c.req.valid('json').customerId;
  if (!(await findSalonCustomer(salonId, customerId))) {
    throw new HTTPException(404, { message: 'Customer not found' });
  }
  await db.insert(salonBlocks).values({ salonId, customerId }).onConflictDoNothing();
  return c.json({ ok: true });
});

app.get('/client-blocks', async (c) => {
  const db = getDb();
  const salonId = c.get('salon').id;
  const [clients, sanctions] = await Promise.all([
    db.query.salonClients.findMany({ where: eq(salonClients.salonId, salonId) }),
    db.query.clientSanctions.findMany({
      where: and(
        eq(clientSanctions.salonId, salonId),
        inArray(clientSanctions.action, ['blocked', 'unblocked']),
      ),
      orderBy: [desc(clientSanctions.createdAt)],
    }),
  ]);
  const latest = new Map<string, (typeof sanctions)[number]>();
  for (const sanction of sanctions) {
    if (!latest.has(sanction.salonClientId)) latest.set(sanction.salonClientId, sanction);
  }
  return c.json({
    blocks: clients
      .filter((client) => latest.get(client.id)?.action === 'blocked')
      .map((client) => ({
        salonClientId: client.id,
        customerId: client.customerId,
        name: client.name,
        email: client.email,
        phone: client.phone,
        reason: latest.get(client.id)?.reason ?? null,
        createdAt: latest.get(client.id)?.createdAt ?? null,
      })),
  });
});

app.post(
  '/client-blocks',
  zValidator(
    'json',
    z.object({
      salonClientId: z.string().uuid(),
      reason: z.string().trim().max(280).nullable().optional(),
    }),
  ),
  async (c) => {
    const db = getDb();
    const salonId = c.get('salon').id;
    const body = c.req.valid('json');
    const client = await db.query.salonClients.findFirst({
      where: and(eq(salonClients.id, body.salonClientId), eq(salonClients.salonId, salonId)),
    });
    if (!client) throw new HTTPException(404, { message: 'Client not found' });
    await db.transaction(async (tx) => {
      await tx.insert(clientSanctions).values({
        salonId,
        salonClientId: client.id,
        action: 'blocked',
        reason: body.reason ?? 'manual',
        actor: 'salon',
      });
      if (client.customerId) {
        await tx
          .insert(salonBlocks)
          .values({ salonId, customerId: client.customerId })
          .onConflictDoNothing();
      }
    });
    return c.json({ ok: true });
  },
);

app.delete('/client-blocks/:salonClientId', async (c) => {
  const db = getDb();
  const salonId = c.get('salon').id;
  const client = await db.query.salonClients.findFirst({
    where: and(
      eq(salonClients.id, c.req.param('salonClientId')),
      eq(salonClients.salonId, salonId),
    ),
  });
  if (!client) throw new HTTPException(404, { message: 'Client not found' });
  await db.transaction(async (tx) => {
    await tx.insert(clientSanctions).values({
      salonId,
      salonClientId: client.id,
      action: 'unblocked',
      reason: 'manual',
      actor: 'salon',
    });
    if (client.customerId) {
      await tx
        .delete(salonBlocks)
        .where(
          and(eq(salonBlocks.salonId, salonId), eq(salonBlocks.customerId, client.customerId)),
        );
    }
  });
  return c.json({ ok: true });
});

app.get('/clients/:id/sanctions', async (c) => {
  const db = getDb();
  const salonId = c.get('salon').id;
  const client = await db.query.salonClients.findFirst({
    where: and(eq(salonClients.id, c.req.param('id')), eq(salonClients.salonId, salonId)),
  });
  if (!client) throw new HTTPException(404, { message: 'Client not found' });
  const sanctions = await db.query.clientSanctions.findMany({
    where: eq(clientSanctions.salonClientId, client.id),
    orderBy: [desc(clientSanctions.createdAt)],
  });
  return c.json({ sanctions });
});

// ── Clients / CRM ───────────────────────────────────────────────────────────
app.get(
  '/customers',
  zValidator(
    'query',
    z.object({ q: z.string().optional(), filter: z.enum(['all', 'absences']).optional() }),
  ),
  async (c) => {
    const db = getDb();
    const salonId = c.get('salon').id;
    const { q, filter } = c.req.valid('query');
    const now = Date.now();

    const rows = await db
      .select({
        customerId: bookings.customerId,
        name: customers.name,
        phone: customers.phone,
        email: customers.email,
        startsAt: bookings.startsAt,
        status: bookings.status,
        priceCents: services.priceCents,
      })
      .from(bookings)
      .innerJoin(customers, eq(bookings.customerId, customers.id))
      .innerJoin(services, eq(bookings.serviceId, services.id))
      .where(eq(bookings.salonId, salonId));

    const blockedRows = await db
      .select({ customerId: salonBlocks.customerId })
      .from(salonBlocks)
      .where(eq(salonBlocks.salonId, salonId));
    const blocked = new Set(blockedRows.map((r) => r.customerId));

    const map = new Map<
      string,
      {
        customerId: string;
        name: string | null;
        phone: string | null;
        email: string | null;
        total: number;
        noShows: number;
        spentCents: number;
        lastVisit: string | null;
      }
    >();
    for (const r of rows) {
      if (!r.customerId) continue;
      const cur = map.get(r.customerId) ?? {
        customerId: r.customerId,
        name: r.name,
        phone: r.phone,
        email: r.email,
        total: 0,
        noShows: 0,
        spentCents: 0,
        lastVisit: null,
      };
      const done =
        r.status === 'completed' || (r.status === 'confirmed' && r.startsAt.getTime() < now);
      if (r.status !== 'cancelled') cur.total++;
      if (done) {
        cur.spentCents += r.priceCents;
        const iso = r.startsAt.toISOString();
        if (!cur.lastVisit || iso > cur.lastVisit) cur.lastVisit = iso;
      }
      if (r.status === 'no_show') cur.noShows++;
      map.set(r.customerId, cur);
    }

    let list = [...map.values()].map((cu) => ({ ...cu, blocked: blocked.has(cu.customerId) }));
    const query = q?.trim().toLowerCase();
    if (query) {
      list = list.filter(
        (cu) => (cu.name ?? '').toLowerCase().includes(query) || (cu.phone ?? '').includes(query),
      );
    }
    if (filter === 'absences') list = list.filter((cu) => cu.noShows > 0);
    list.sort(
      (a, b) =>
        (b.lastVisit ? Date.parse(b.lastVisit) : 0) - (a.lastVisit ? Date.parse(a.lastVisit) : 0),
    );
    return c.json({ customers: list });
  },
);

app.get('/customers/:customerId', async (c) => {
  const db = getDb();
  const salonId = c.get('salon').id;
  const customerId = c.req.param('customerId');
  const now = Date.now();

  const customer = await findSalonCustomer(salonId, customerId);
  if (!customer) throw new HTTPException(404, { message: 'Customer not found' });

  const history = await db
    .select({
      id: bookings.id,
      startsAt: bookings.startsAt,
      status: bookings.status,
      cancellationReason: bookings.cancellationReason,
      cancelledBy: bookings.cancelledBy,
      serviceName: services.name,
      stylistName: stylists.name,
      priceCents: services.priceCents,
    })
    .from(bookings)
    .innerJoin(services, eq(bookings.serviceId, services.id))
    .innerJoin(stylists, eq(bookings.stylistId, stylists.id))
    .where(and(eq(bookings.salonId, salonId), eq(bookings.customerId, customerId)))
    .orderBy(desc(bookings.startsAt));

  let total = 0;
  let done = 0;
  let noShows = 0;
  let spentCents = 0;
  let lastVisit: string | null = null;
  for (const b of history) {
    const isDone =
      b.status === 'completed' || (b.status === 'confirmed' && b.startsAt.getTime() < now);
    if (b.status !== 'cancelled') total++;
    if (isDone) {
      done++;
      spentCents += b.priceCents;
      const iso = b.startsAt.toISOString();
      if (!lastVisit || iso > lastVisit) lastVisit = iso;
    }
    if (b.status === 'no_show') noShows++;
  }

  const [noteRow] = await db
    .select({ note: customerNotes.note })
    .from(customerNotes)
    .where(and(eq(customerNotes.salonId, salonId), eq(customerNotes.customerId, customerId)))
    .limit(1);
  const [block] = await db
    .select({ id: salonBlocks.id })
    .from(salonBlocks)
    .where(and(eq(salonBlocks.salonId, salonId), eq(salonBlocks.customerId, customerId)))
    .limit(1);

  const salon = c.get('salon');
  const loyalty =
    salon.loyaltyEnabled && salon.loyaltyThreshold
      ? {
          threshold: salon.loyaltyThreshold,
          reward: salon.loyaltyReward,
          ...(await loyaltyStatus(salonId, customerId, salon.loyaltyThreshold)),
        }
      : null;

  return c.json({
    customer: {
      id: customer.id,
      name: customer.name,
      email: customer.email,
      phone: customer.phone,
    },
    stats: { total, done, noShows, spentCents, lastVisit },
    history,
    note: noteRow?.note ?? '',
    blocked: Boolean(block),
    loyalty,
  });
});

app.put(
  '/customers/:customerId/note',
  zValidator('json', z.object({ note: z.string().max(2000) })),
  async (c) => {
    const db = getDb();
    const salonId = c.get('salon').id;
    const customerId = c.req.param('customerId');
    const { note } = c.req.valid('json');
    if (!(await findSalonCustomer(salonId, customerId))) {
      throw new HTTPException(404, { message: 'Customer not found' });
    }
    await db
      .insert(customerNotes)
      .values({ salonId, customerId, note, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: [customerNotes.salonId, customerNotes.customerId],
        set: { note, updatedAt: new Date() },
      });
    return c.json({ ok: true });
  },
);

// ── Loyalty (opt-in stamp card; the salon sets the reward) ───────────────────
app.get('/loyalty', (c) => {
  const s = c.get('salon');
  return c.json({
    enabled: s.loyaltyEnabled,
    threshold: s.loyaltyThreshold,
    reward: s.loyaltyReward,
  });
});

app.put(
  '/loyalty',
  zValidator(
    'json',
    z.object({
      enabled: z.boolean(),
      threshold: z.number().int().min(2).max(50).optional().nullable(),
      reward: z.string().trim().max(80).optional().nullable(),
    }),
  ),
  async (c) => {
    const db = getDb();
    const body = c.req.valid('json');
    const [salon] = await db
      .update(salons)
      .set({
        loyaltyEnabled: body.enabled,
        loyaltyThreshold: body.threshold ?? null,
        loyaltyReward: body.reward?.trim() || null,
      })
      .where(eq(salons.id, c.get('salon').id))
      .returning();
    return c.json({ salon });
  },
);

// Mark a loyalty reward as granted to a customer (only when one is available).
app.post('/customers/:customerId/redeem-loyalty', async (c) => {
  const db = getDb();
  const salon = c.get('salon');
  if (!salon.loyaltyEnabled || !salon.loyaltyThreshold) {
    throw new HTTPException(400, { message: 'loyalty_off' });
  }
  const customerId = c.req.param('customerId');
  if (!(await findSalonCustomer(salon.id, customerId))) {
    throw new HTTPException(404, { message: 'Customer not found' });
  }
  const status = await loyaltyStatus(salon.id, customerId, salon.loyaltyThreshold);
  if (status.rewardsAvailable < 1) throw new HTTPException(409, { message: 'no_reward' });
  await db.insert(loyaltyRedemptions).values({ salonId: salon.id, customerId });
  return c.json({ ok: true });
});

// Customer reviews (rating + optional comment). googleReviewUrl is set via the
// profile (salonSchema), the funnel itself lives on the customer side.
app.get('/reviews', async (c) => {
  const db = getDb();
  const salon = c.get('salon');
  const rows = await db
    .select({
      id: reviews.id,
      rating: reviews.rating,
      comment: reviews.comment,
      createdAt: reviews.createdAt,
      customerName: customers.name,
    })
    .from(reviews)
    .leftJoin(customers, eq(reviews.customerId, customers.id))
    .where(eq(reviews.salonId, salon.id))
    .orderBy(desc(reviews.createdAt))
    .limit(100);
  const count = rows.length;
  const average = count ? rows.reduce((acc, r) => acc + r.rating, 0) / count : 0;
  return c.json({ googleReviewUrl: salon.googleReviewUrl, average, count, reviews: rows });
});

// ── Re-booking nudges ("¿repetimos?") ───────────────────────────────────────
app.get('/rebook', (c) => c.json({ intervalWeeks: c.get('salon').rebookIntervalWeeks }));

app.put(
  '/rebook',
  zValidator('json', z.object({ intervalWeeks: z.number().int().min(1).max(52).nullable() })),
  async (c) => {
    const db = getDb();
    const [salon] = await db
      .update(salons)
      .set({ rebookIntervalWeeks: c.req.valid('json').intervalWeeks })
      .where(eq(salons.id, c.get('salon').id))
      .returning();
    return c.json({ salon });
  },
);

// Customers whose last visit is older than the interval and who have no upcoming booking.
app.get('/rebook-due', async (c) => {
  const db = getDb();
  const salon = c.get('salon');
  if (!salon.rebookIntervalWeeks) return c.json({ customers: [] });
  const now = new Date();
  const cutoff = new Date(Date.now() - salon.rebookIntervalWeeks * 7 * 86400000);

  const lastVisits = await db
    .select({ customerId: bookings.customerId, lastVisit: sql<string>`max(${bookings.startsAt})` })
    .from(bookings)
    .where(
      and(
        eq(bookings.salonId, salon.id),
        inArray(bookings.status, ['confirmed', 'completed']),
        lt(bookings.startsAt, now),
        isNotNull(bookings.customerId),
      ),
    )
    .groupBy(bookings.customerId);
  const future = await db
    .selectDistinct({ customerId: bookings.customerId })
    .from(bookings)
    .where(
      and(
        eq(bookings.salonId, salon.id),
        eq(bookings.status, 'confirmed'),
        gte(bookings.startsAt, now),
        isNotNull(bookings.customerId),
      ),
    );
  const futureSet = new Set(future.map((f) => f.customerId));
  const due = lastVisits.filter(
    (v) => v.customerId && new Date(v.lastVisit) < cutoff && !futureSet.has(v.customerId),
  );
  if (due.length === 0) return c.json({ customers: [] });

  const ids = due.map((d) => d.customerId as string);
  const custs = await db.query.customers.findMany({ where: inArray(customers.id, ids) });
  const byId = new Map(custs.map((cu) => [cu.id, cu]));
  const result = due
    .map((d) => ({
      id: d.customerId,
      name: byId.get(d.customerId as string)?.name ?? null,
      phone: byId.get(d.customerId as string)?.phone ?? null,
      lastVisit: d.lastVisit,
    }))
    .sort((a, b) => (a.lastVisit < b.lastVisit ? -1 : 1));
  return c.json({ customers: result });
});

// ── Workers (team) — add by UID + invitation link ───────────────────────────
app.post(
  '/stylists/by-uid',
  zValidator('json', z.object({ uid: z.string().min(1) })),
  async (c) => {
    const db = getDb();
    const salonId = c.get('salon').id;
    const uid = c.req.valid('json').uid.trim().toUpperCase();
    const worker = await db.query.workers.findFirst({ where: eq(workers.uid, uid) });
    if (!worker) throw new HTTPException(404, { message: 'worker_not_found' });

    const already = await db.query.stylists.findFirst({
      where: and(eq(stylists.salonId, salonId), eq(stylists.workerId, worker.id)),
    });
    if (already) {
      if (already.isActive) throw new HTTPException(409, { message: 'already_in_team' });
      const [reactivated] = await db
        .update(stylists)
        .set({ isActive: true, name: worker.name ?? already.name })
        .where(eq(stylists.id, already.id))
        .returning();
      return c.json({ stylist: reactivated });
    }

    const [row] = await db
      .insert(stylists)
      .values({ salonId, name: worker.name ?? 'Barber', workerId: worker.id })
      .returning();
    return c.json({ stylist: row }, 201);
  },
);

app.get('/worker-invite', async (c) => {
  const db = getDb();
  const salon = c.get('salon');
  let code = salon.workerInviteCode;
  if (!code) {
    code = generateUid(10);
    await db.update(salons).set({ workerInviteCode: code }).where(eq(salons.id, salon.id));
  }
  return c.json({ code });
});

app.post('/worker-invite/regenerate', async (c) => {
  const db = getDb();
  const code = generateUid(10);
  await db
    .update(salons)
    .set({ workerInviteCode: code })
    .where(eq(salons.id, c.get('salon').id));
  return c.json({ code });
});

// ── Closures (holidays) ─────────────────────────────────────────────────────
app.get('/closures', async (c) => {
  const db = getDb();
  const today = utcToLocalDateString(new Date(), c.get('salon').timezone);
  const rows = await db
    .select({ id: salonClosures.id, date: salonClosures.date })
    .from(salonClosures)
    .where(and(eq(salonClosures.salonId, c.get('salon').id), gte(salonClosures.date, today)))
    .orderBy(asc(salonClosures.date));
  return c.json({ closures: rows });
});

app.post('/closures', zValidator('json', z.object({ date: dateSchema })), async (c) => {
  const db = getDb();
  await db
    .insert(salonClosures)
    .values({ salonId: c.get('salon').id, date: c.req.valid('json').date })
    .onConflictDoNothing();
  return c.json({ ok: true }, 201);
});

app.delete('/closures/:id', async (c) => {
  const db = getDb();
  await db
    .delete(salonClosures)
    .where(
      and(eq(salonClosures.id, c.req.param('id')), eq(salonClosures.salonId, c.get('salon').id)),
    );
  return c.json({ ok: true });
});

export const adminRoutes = app;

/** Local-date strings (YYYY-MM-DD) for Monday and Sunday of the week of `day`. */
function weekRange(day: string): [string, string] {
  const d = new Date(`${day}T12:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7; // 0 = Monday
  const mon = new Date(d);
  mon.setUTCDate(d.getUTCDate() - dow);
  const sun = new Date(mon);
  sun.setUTCDate(mon.getUTCDate() + 6);
  return [mon.toISOString().slice(0, 10), sun.toISOString().slice(0, 10)];
}

/** The last `n` month keys (YYYY-MM) ending at `month`, oldest first. */
function lastMonths(month: string, n: number): string[] {
  const [y, m] = month.split('-').map(Number);
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1 - i, 1));
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}
