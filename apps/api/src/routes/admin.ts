import { zValidator } from '@hono/zod-validator';
import {
  bookings,
  customerNotes,
  customers,
  getDb,
  loyaltyRedemptions,
  openingHours,
  reviews,
  salonBlocks,
  salonClosures,
  salons,
  serviceStylists,
  services,
  stylistHours,
  stylists,
  timeBlocks,
  workers,
} from '@korttes/db';
import {
  billingInfoSchema,
  dateSchema,
  localToUtcIso,
  MINUTES_IN_DAY,
  salonSchema,
  salonUpdateSchema,
  serviceSchema,
  stylistSchema,
  utcToLocalDateString,
  weeklyHoursSchema,
} from '@korttes/shared';
import { and, asc, count, desc, eq, gt, gte, inArray, isNotNull, lt, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { createBooking, getDayAvailability, pgErrorCode, SlotTakenError } from '../lib/booking.js';
import { hasImageSignature, logoExtension } from '../lib/images.js';
import { loyaltyStatus } from '../lib/loyalty.js';
import { formatWhen, sendPush } from '../lib/push.js';
import { ensureReferralCode, referralCount } from '../lib/referrals.js';
import { getSupabaseAdmin } from '../lib/supabase.js';
import { completeWaitlistForBooking, notifyWaitlistForFreedBooking } from '../lib/waitlist.js';
import { generateUid } from '../lib/worker.js';
import {
  requireActiveSubscription,
  requireAuth,
  requireSalon,
  type SalonVariables,
} from '../middleware/auth.js';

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

const app = new Hono<{ Variables: SalonVariables }>();

app.use('*', requireAuth);

app.get('/me', (c) => {
  return c.json({ salon: c.get('salon') });
});

app.post('/salon', zValidator('json', salonSchema), async (c) => {
  if (c.get('salon')) throw new HTTPException(409, { message: 'Salon already exists' });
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

// Everything below requires a provisioned salon.
app.use('*', requireSalon);

app.patch('/salon', zValidator('json', salonUpdateSchema), async (c) => {
  const db = getDb();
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
app.post('/logo', requireActiveSubscription, async (c) => {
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
  const [row] = await db
    .insert(stylists)
    .values({ ...c.req.valid('json'), salonId: c.get('salon').id })
    .returning();
  return c.json({ stylist: row }, 201);
});

app.patch('/stylists/:id', zValidator('json', stylistSchema.partial()), async (c) => {
  const db = getDb();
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
  // Attach the assigned stylist ids (empty array = every stylist does it).
  const links = await db
    .select({ serviceId: serviceStylists.serviceId, stylistId: serviceStylists.stylistId })
    .from(serviceStylists)
    .innerJoin(services, eq(serviceStylists.serviceId, services.id))
    .where(eq(services.salonId, salonId));
  const map = new Map<string, string[]>();
  for (const l of links) {
    const arr = map.get(l.serviceId) ?? [];
    arr.push(l.stylistId);
    map.set(l.serviceId, arr);
  }
  return c.json({ services: rows.map((s) => ({ ...s, stylistIds: map.get(s.id) ?? [] })) });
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
  const [row] = await db
    .insert(services)
    .values({ ...c.req.valid('json'), salonId: c.get('salon').id })
    .returning();
  return c.json({ service: row }, 201);
});

app.patch('/services/:id', zValidator('json', serviceSchema.partial()), async (c) => {
  const db = getDb();
  const [row] = await db
    .update(services)
    .set(c.req.valid('json'))
    .where(and(eq(services.id, c.req.param('id')), eq(services.salonId, c.get('salon').id)))
    .returning();
  if (!row) throw new HTTPException(404, { message: 'Service not found' });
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
  if (hasBookings) {
    await db.update(services).set({ isActive: false }).where(eq(services.id, id));
    return c.json({ deleted: false, deactivated: true });
  }
  await db.delete(services).where(eq(services.id, id));
  return c.json({ deleted: true, deactivated: false });
});

// Everything below is an operational paid capability. Keeping this guard in
// the API prevents bypassing the web panel's subscription redirect.
app.use('*', requireActiveSubscription);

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
      customerName: bookings.customerName,
      customerPhone: bookings.customerPhone,
      stylistId: bookings.stylistId,
      stylistName: stylists.name,
      serviceName: services.name,
      priceCents: services.priceCents,
    })
    .from(bookings)
    .innerJoin(stylists, eq(bookings.stylistId, stylists.id))
    .innerJoin(services, eq(bookings.serviceId, services.id))
    .where(
      and(eq(bookings.salonId, salon.id), gte(bookings.startsAt, from), lt(bookings.startsAt, to)),
    )
    .orderBy(asc(bookings.startsAt));

  return c.json({ date, bookings: rows });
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

// Owner-created booking (walk-in / phone). No customer account needed.
const timeRe = /^([01]\d|2[0-3]):[0-5]\d$/;
app.post(
  '/bookings',
  zValidator(
    'json',
    z.object({
      serviceId: z.string().uuid(),
      stylistId: z.string().uuid().optional(),
      date: dateSchema,
      time: z.string().regex(timeRe),
      customerName: z.string().trim().min(1).max(80),
      customerPhone: z.string().trim().min(3).max(32),
    }),
  ),
  async (c) => {
    const db = getDb();
    const salon = c.get('salon');
    const body = c.req.valid('json');
    if (body.date < utcToLocalDateString(new Date(), salon.timezone)) {
      throw new HTTPException(400, { message: 'date_in_past' });
    }
    const service = await db.query.services.findFirst({
      where: and(eq(services.id, body.serviceId), eq(services.salonId, salon.id)),
    });
    if (!service) throw new HTTPException(404, { message: 'Service not found' });
    try {
      const booking = await createBooking({
        salon,
        service,
        dateStr: body.date,
        time: body.time,
        stylistId: body.stylistId ?? null,
        customerName: body.customerName,
        customerPhone: body.customerPhone,
        customerEmail: null,
        customerLang: 'es',
        customerId: null,
      });
      return c.json({ booking }, 201);
    } catch (err) {
      if (err instanceof SlotTakenError) throw new HTTPException(409, { message: 'slot_taken' });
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
    const slots = await getDayAvailability(salon, service, body.date, body.stylistId, {
      excludeBookingId: existing.id,
    });
    if (!slots.some((slot) => slot.time === body.time)) {
      throw new HTTPException(409, { message: 'slot_taken' });
    }

    const [h, m] = body.time.split(':').map(Number);
    const startMin = (h ?? 0) * 60 + (m ?? 0);
    const startsAt = new Date(localToUtcIso(body.date, startMin, salon.timezone));
    const endsAt = new Date(
      localToUtcIso(body.date, startMin + service.durationMinutes, salon.timezone),
    );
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
        .where(and(eq(bookings.id, existing.id), eq(bookings.salonId, salon.id)))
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
        eq(bookings.status, 'confirmed'),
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
    .where(and(eq(bookings.id, c.req.param('id')), eq(bookings.salonId, c.get('salon').id)))
    .returning();
  if (!row) throw new HTTPException(404, { message: 'Booking not found' });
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
    if (value && existing.startsAt.getTime() > Date.now()) {
      throw new HTTPException(400, { message: 'Booking has not started yet' });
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
      .where(eq(bookings.id, existing.id))
      .returning();

    // Auto-block the customer once they cross the salon's no-show threshold.
    if (value && existing.customerId && salon.maxNoShows != null) {
      const [agg] = await db
        .select({ n: count() })
        .from(bookings)
        .where(
          and(
            eq(bookings.salonId, salon.id),
            eq(bookings.customerId, existing.customerId),
            eq(bookings.status, 'no_show'),
          ),
        );
      if ((agg?.n ?? 0) >= salon.maxNoShows) {
        await db
          .insert(salonBlocks)
          .values({ salonId: salon.id, customerId: existing.customerId })
          .onConflictDoNothing();
      }
    }
    return c.json({ booking: row });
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
      priceCents: services.priceCents,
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
    const done = r.status === 'confirmed' && isPast;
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
      const done = r.status === 'confirmed' && r.startsAt.getTime() < now;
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
    const isDone = b.status === 'confirmed' && b.startsAt.getTime() < now;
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
        eq(bookings.status, 'confirmed'),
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
    if (already) throw new HTTPException(409, { message: 'already_in_team' });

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
