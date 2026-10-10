import { zValidator } from '@hono/zod-validator';
import {
  bookings,
  getDb,
  openingHours,
  salonBlocks,
  salonClosures,
  salons,
  serviceComboItems,
  serviceOptions,
  serviceStylists,
  services,
  slotHolds,
  stylists,
  waitlistEntries,
  workers,
} from '@korttes/db';
import {
  availabilityQuerySchema,
  BOOKING_MAX_DAYS_AHEAD,
  createBookingSchema,
  hasProPlan,
  minutesToTimeString,
  utcToLocalDateString,
  utcToLocalMinutes,
  waitlistJoinSchema,
} from '@korttes/shared';
import { and, asc, count, eq, gte, inArray, isNull } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import {
  CustomerDailyLimitError,
  createBooking,
  getDayAvailability,
  pgErrorCode,
  SlotTakenError,
} from '../lib/booking.js';
import { customerModificationPolicy } from '../lib/booking-policy.js';
import { authUserFromHeader, ensureCustomer } from '../lib/customer.js';
import { freeProfessional, planSummary } from '../lib/plans.js';
import { formatWhen, sendPush } from '../lib/push.js';
import {
  bookingNeedsConfirmation,
  clientRiskProfile,
  ensureSalonClient,
  registerClientReferral,
} from '../lib/salon-client.js';
import {
  allowedStylistsForSelection,
  quoteServiceSelectionTimes,
  type ResolvedServiceSelection,
  resolveServiceSelection,
  ServiceSelectionError,
} from '../lib/service-selection.js';
import { completeWaitlistForBooking, notifyWaitlistForFreedBooking } from '../lib/waitlist.js';
import { assertRateLimit } from '../middleware/rate-limit.js';

async function getSalonBySlug(slug: string) {
  const db = getDb();
  const salon = await db.query.salons.findFirst({ where: eq(salons.slug, slug) });
  if (!salon) throw new HTTPException(404, { message: 'Salon not found' });
  // Both plans can accept bookings unless the salon is suspended or hidden.
  if (salon.accessSuspended || !salon.isPublic) {
    throw new HTTPException(404, { message: 'Salon not available' });
  }
  return salon;
}

function assertBookableDate(dateStr: string, timezone: string) {
  const today = utcToLocalDateString(new Date(), timezone);
  const max = new Date();
  max.setDate(max.getDate() + BOOKING_MAX_DAYS_AHEAD);
  const maxStr = utcToLocalDateString(max, timezone);
  if (dateStr < today || dateStr > maxStr) {
    throw new HTTPException(400, { message: 'Date out of bookable range' });
  }
}

function inclusiveDates(from: string, to: string, maxDays = 31): string[] {
  const start = new Date(`${from}T12:00:00.000Z`);
  const end = new Date(`${to}T12:00:00.000Z`);
  const result: string[] = [];
  for (let cursor = start; cursor <= end && result.length < maxDays; ) {
    result.push(cursor.toISOString().slice(0, 10));
    cursor = new Date(cursor.getTime() + 24 * 60 * 60 * 1000);
  }
  if (result.at(-1) !== to) throw new HTTPException(400, { message: 'waitlist_range_too_long' });
  return result;
}

export const publicRoutes = new Hono()
  .get('/salons/:slug', async (c) => {
    const db = getDb();
    const salon = await getSalonBySlug(c.req.param('slug'));
    const [salonServices, salonStylists, hours] = await Promise.all([
      db.query.services.findMany({
        where: and(eq(services.salonId, salon.id), eq(services.isActive, true)),
        orderBy: [asc(services.sortOrder)],
      }),
      db.query.stylists.findMany({
        where: and(eq(stylists.salonId, salon.id), eq(stylists.isActive, true)),
        orderBy: [asc(stylists.sortOrder)],
      }),
      db.query.openingHours.findMany({
        where: eq(openingHours.salonId, salon.id),
        orderBy: [asc(openingHours.weekday)],
      }),
    ]);
    const today = utcToLocalDateString(new Date(), salon.timezone);
    const freeStylistId = hasProPlan(salon) ? null : await freeProfessional(salon);
    const serviceIds = salonServices.map((service) => service.id);
    const [closures, optionRows, comboRows, assignmentRows] = await Promise.all([
      db.query.salonClosures.findMany({
        where: and(eq(salonClosures.salonId, salon.id), gte(salonClosures.date, today)),
      }),
      serviceIds.length
        ? db.query.serviceOptions.findMany({
            where: and(
              inArray(serviceOptions.serviceId, serviceIds),
              eq(serviceOptions.isActive, true),
            ),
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
      serviceIds.length
        ? db
            .select({
              serviceId: serviceStylists.serviceId,
              stylistId: serviceStylists.stylistId,
            })
            .from(serviceStylists)
            .where(inArray(serviceStylists.serviceId, serviceIds))
        : Promise.resolve([]),
    ]);
    return c.json({
      salon: {
        name: salon.name,
        slug: salon.slug,
        address: salon.address,
        phone: salon.phone,
        timezone: salon.timezone,
        logoUrl: salon.logoUrl,
        publicNotice: salon.publicNotice,
        instagram: salon.instagram,
        waitlistEnabled: hasProPlan(salon),
      },
      closedDates: closures.map((cl) => cl.date),
      services: salonServices.map((s) => ({
        id: s.id,
        name: s.name,
        description: s.description,
        category: s.category,
        imageUrl: s.imageUrl,
        kind: s.kind,
        durationMinutes: s.durationMinutes,
        priceCents: s.priceCents,
        intakePrompt: s.intakePrompt,
        rebookIntervalWeeks: s.rebookIntervalWeeks,
        options: optionRows
          .filter((option) => option.serviceId === s.id)
          .map((option) => ({
            id: option.id,
            kind: option.kind,
            name: option.name,
            durationMinutes: option.durationMinutes,
            priceCents: option.priceCents,
            isDefault: option.isDefault,
          })),
        comboServiceIds: comboRows
          .filter((item) => item.comboServiceId === s.id)
          .map((item) => item.componentServiceId),
        stylistIds: assignmentRows
          .filter((item) => item.serviceId === s.id)
          .map((item) => item.stylistId),
      })),
      stylists: salonStylists
        .filter((s) => hasProPlan(salon) || s.id === freeStylistId)
        .map((s) => ({ id: s.id, name: s.name })),
      openingHours: hours.map((h) => ({
        weekday: h.weekday,
        opensAt: h.opensAt,
        closesAt: h.closesAt,
        breakStartsAt: h.breakStartsAt,
        breakEndsAt: h.breakEndsAt,
      })),
    });
  })
  .get('/salons/:slug/availability', zValidator('query', availabilityQuerySchema), async (c) => {
    const db = getDb();
    const salon = await getSalonBySlug(c.req.param('slug'));
    const { serviceId, date, stylistId, optionIds, holdToken } = c.req.valid('query');
    assertBookableDate(date, salon.timezone);

    const service = await db.query.services.findFirst({
      where: and(eq(services.id, serviceId), eq(services.salonId, salon.id)),
    });
    if (!service) throw new HTTPException(404, { message: 'Service not found' });

    if (holdToken) {
      const authUser = await authUserFromHeader(c.req.header('authorization'));
      if (!authUser) throw new HTTPException(401, { message: 'login_required' });
      const customer = await ensureCustomer(authUser.id, { email: authUser.email ?? null });
      const hold = await db.query.slotHolds.findFirst({
        where: and(
          eq(slotHolds.token, holdToken),
          eq(slotHolds.customerId, customer.id),
          eq(slotHolds.salonId, salon.id),
          eq(slotHolds.serviceId, service.id),
          gte(slotHolds.expiresAt, new Date()),
        ),
      });
      if (!hold) throw new HTTPException(404, { message: 'hold_not_found' });
    }

    try {
      const selection = await resolveServiceSelection({
        salonId: salon.id,
        service,
        optionIds,
      });
      const allowedStylistIds = await allowedStylistsForSelection(selection.assignmentServiceIds);
      const bookingLimitReached =
        !hasProPlan(salon) && (await planSummary(salon, date.slice(0, 7))).remaining === 0;
      const slots = bookingLimitReached
        ? []
        : await getDayAvailability(salon, service, date, stylistId, {
            durationMinutes: selection.durationMinutes,
            allowedStylistIds,
            holdToken,
          });
      const quotes = await quoteServiceSelectionTimes({
        salonId: salon.id,
        selection,
        date,
        times: slots.map((slot) => slot.time),
        timezone: salon.timezone,
      });
      const quotesByTime = new Map(quotes.map((quote) => [quote.time, quote]));
      return c.json({
        date,
        bookingLimitReached,
        slots: slots.map((slot) => ({ ...slot, quote: quotesByTime.get(slot.time) })),
        selection: {
          durationMinutes: selection.durationMinutes,
          priceCents: selection.originalPriceCents,
          originalPriceCents: selection.originalPriceCents,
          discountCents: 0,
          promotion: null,
        },
      });
    } catch (error) {
      if (error instanceof ServiceSelectionError) {
        throw new HTTPException(400, { message: error.message });
      }
      throw error;
    }
  })
  .post('/bookings', zValidator('json', createBookingSchema), async (c) => {
    const db = getDb();
    const body = c.req.valid('json');
    const salon = await getSalonBySlug(body.slug);
    assertBookableDate(body.date, salon.timezone);

    const service = await db.query.services.findFirst({
      where: and(eq(services.id, body.serviceId), eq(services.salonId, salon.id)),
    });
    if (!service) throw new HTTPException(404, { message: 'Service not found' });

    // Booking requires a logged-in customer: the booking links to their account
    // (and backfills their profile). This kills anonymous/phantom bookings.
    const authUser = await authUserFromHeader(c.req.header('authorization'));
    if (!authUser) {
      throw new HTTPException(401, { message: 'login_required' });
    }
    assertRateLimit({
      name: 'create-booking-user',
      key: `${salon.id}:${authUser.id}`,
      limit: 5,
      windowMs: 10 * 60 * 1000,
    });
    const customer = await ensureCustomer(authUser.id, {
      email: authUser.email ?? body.customerEmail ?? null,
      name: body.customerName ?? null,
      phone: body.customerPhone ?? null,
    });
    const customerId = customer.id;
    const customerName =
      body.customerName ?? customer.name ?? authUser.email?.split('@')[0] ?? 'Cliente';
    const customerPhone = body.customerPhone ?? customer.phone ?? null;
    const customerEmail = body.customerEmail ?? customer.email ?? authUser.email ?? null;
    const salonClient = await ensureSalonClient({
      salonId: salon.id,
      customerId,
      name: customerName,
      phone: customerPhone,
      email: customerEmail,
      source: 'online',
    });
    const risk = await clientRiskProfile({
      salonId: salon.id,
      salonClientId: salonClient.id,
      customerId,
    });

    // ── Protection (anti-abuse), configured per salon ──
    if (risk.isBlocked) {
      throw new HTTPException(403, { message: salon.sanctionMessage || 'blocked' });
    }
    if (salon.maxActiveBookings != null) {
      const [agg] = await db
        .select({ n: count() })
        .from(bookings)
        .where(
          and(
            eq(bookings.salonId, salon.id),
            eq(bookings.customerId, customerId),
            eq(bookings.status, 'confirmed'),
            gte(bookings.startsAt, new Date()),
          ),
        );
      if ((agg?.n ?? 0) >= salon.maxActiveBookings) {
        throw new HTTPException(409, { message: 'too_many_active' });
      }
    }
    if (!salon.allowSameDay && body.date === utcToLocalDateString(new Date(), salon.timezone)) {
      throw new HTTPException(400, { message: 'no_same_day' });
    }

    try {
      let requestedStylistId = body.stylistId ?? null;
      let waitlistEntryId: string | null = null;
      if (body.holdToken) {
        const hold = await db.query.slotHolds.findFirst({
          where: and(
            eq(slotHolds.token, body.holdToken),
            eq(slotHolds.customerId, customerId),
            eq(slotHolds.salonId, salon.id),
            eq(slotHolds.serviceId, service.id),
            gte(slotHolds.expiresAt, new Date()),
          ),
        });
        if (!hold) throw new HTTPException(409, { message: 'hold_expired' });
        const holdDate = utcToLocalDateString(hold.startsAt, salon.timezone);
        const holdTime = minutesToTimeString(utcToLocalMinutes(hold.startsAt, salon.timezone));
        if (holdDate !== body.date || holdTime !== body.time) {
          throw new HTTPException(400, { message: 'hold_slot_mismatch' });
        }
        const waitlist = await db.query.waitlistEntries.findFirst({
          where: and(
            eq(waitlistEntries.id, hold.waitlistEntryId),
            eq(waitlistEntries.customerId, customerId),
          ),
        });
        if (!waitlist) throw new HTTPException(409, { message: 'hold_expired' });
        const selected = [...new Set(body.optionIds ?? [])].sort();
        const held = [...new Set(waitlist.optionIds)].sort();
        if (selected.join(',') !== held.join(',')) {
          throw new HTTPException(400, { message: 'hold_options_mismatch' });
        }
        requestedStylistId = hold.stylistId;
        waitlistEntryId = waitlist.id;
      }

      const selection = await resolveServiceSelection({
        salonId: salon.id,
        service,
        optionIds: body.optionIds,
        promotionId: body.promotionId,
        appointment: { date: body.date, time: body.time, timezone: salon.timezone },
      });
      const allowedStylistIds = await allowedStylistsForSelection(selection.assignmentServiceIds);
      if (allowedStylistIds?.size === 0) {
        throw new HTTPException(409, { message: 'no_combo_stylist' });
      }
      const booking = await createBooking({
        salon,
        service,
        dateStr: body.date,
        time: body.time,
        stylistId: requestedStylistId,
        customerName,
        customerPhone,
        customerEmail,
        customerLang: body.lang ?? 'es',
        customerId,
        salonClientId: salonClient.id,
        source: 'online',
        selection,
        allowedStylistIds,
        intakeResponse: body.intakeResponse,
        confirmationRequired: bookingNeedsConfirmation(salon, risk),
        waitlistEntryId,
        holdToken: body.holdToken,
      });
      await completeWaitlistForBooking(booking);
      if (hasProPlan(salon) && salon.clientReferralEnabled) {
        await registerClientReferral({
          salonId: salon.id,
          referredSalonClientId: salonClient.id,
          referralCode: body.referralCode,
          referrerReward: salon.clientReferralReward,
          referredReward: salon.clientReferralWelcomeReward,
        });
      }

      // Notify the salon owner (and the assigned worker, if linked). Fire-and-
      // forget: a push failure must never break the booking.
      void (async () => {
        const when = formatWhen(booking.startsAt, salon.timezone);
        const summary = `${customerName}\n${service.name} · ${when}`;
        await sendPush(salon.authUserId, {
          title: 'Nueva reserva',
          body: summary,
          url: '/panel',
        });
        if (booking.stylistId) {
          const stylist = await db.query.stylists.findFirst({
            where: eq(stylists.id, booking.stylistId),
          });
          if (stylist?.workerId && stylist.notifyNewBooking) {
            const worker = await db.query.workers.findFirst({
              where: eq(workers.id, stylist.workerId),
            });
            if (worker) {
              await sendPush(worker.authUserId, {
                title: 'Nueva reserva',
                body: summary,
                url: '/trabajador',
              });
            }
          }
        }
      })().catch((err) => console.error('[push] new booking', err));

      if (booking.confirmationStatus === 'pending') {
        void sendPush(authUser.id, {
          title: body.lang === 'ca' ? 'Confirma la teva cita' : 'Confirma tu cita',
          body:
            body.lang === 'ca'
              ? `${salon.name}\n${service.name} · Confirma-la des de les teves reserves.`
              : `${salon.name}\n${service.name} · Confírmala desde tus reservas.`,
          url: '/mis-reservas',
        }).catch((error) => console.error('[push] booking confirmation', error));
      }

      return c.json(
        {
          booking: {
            id: booking.id,
            startsAt: booking.startsAt,
            endsAt: booking.endsAt,
            status: booking.status,
            confirmationStatus: booking.confirmationStatus,
            confirmationDueAt: booking.confirmationDueAt,
            priceCents: booking.priceCentsSnapshot,
          },
          cancelToken: booking.cancelToken,
        },
        201,
      );
    } catch (err) {
      if (err instanceof SlotTakenError) {
        throw new HTTPException(409, { message: 'slot_taken' });
      }
      if (err instanceof CustomerDailyLimitError) {
        throw new HTTPException(409, { message: 'stylist_daily_limit' });
      }
      if (err instanceof ServiceSelectionError) {
        throw new HTTPException(400, { message: err.message });
      }
      throw err;
    }
  })
  .post('/waitlist', zValidator('json', waitlistJoinSchema), async (c) => {
    const db = getDb();
    const body = c.req.valid('json');
    const salon = await getSalonBySlug(body.slug);
    if (!hasProPlan(salon)) throw new HTTPException(402, { message: 'pro_required' });
    assertBookableDate(body.date, salon.timezone);
    const dateTo = body.dateTo ?? body.date;
    assertBookableDate(dateTo, salon.timezone);
    const dates = inclusiveDates(body.date, dateTo);
    if (!salon.allowSameDay && body.date === utcToLocalDateString(new Date(), salon.timezone)) {
      throw new HTTPException(400, { message: 'no_same_day' });
    }
    const authUser = await authUserFromHeader(c.req.header('authorization'));
    if (!authUser) throw new HTTPException(401, { message: 'login_required' });
    assertRateLimit({
      name: 'join-waitlist-user',
      key: `${salon.id}:${authUser.id}`,
      limit: 8,
      windowMs: 10 * 60 * 1000,
    });
    const customer = await ensureCustomer(authUser.id, { email: authUser.email ?? null });

    const [service, blocked] = await Promise.all([
      db.query.services.findFirst({
        where: and(
          eq(services.id, body.serviceId),
          eq(services.salonId, salon.id),
          eq(services.isActive, true),
        ),
      }),
      db.query.salonBlocks.findFirst({
        where: and(eq(salonBlocks.salonId, salon.id), eq(salonBlocks.customerId, customer.id)),
      }),
    ]);
    if (!service) throw new HTTPException(404, { message: 'Service not found' });
    if (blocked) throw new HTTPException(403, { message: salon.sanctionMessage || 'blocked' });

    let selection: ResolvedServiceSelection;
    try {
      selection = await resolveServiceSelection({
        salonId: salon.id,
        service,
        optionIds: body.optionIds,
      });
    } catch (error) {
      if (error instanceof ServiceSelectionError) {
        throw new HTTPException(400, { message: error.message });
      }
      throw error;
    }
    const allowedStylistIds = await allowedStylistsForSelection(selection.assignmentServiceIds);
    if (allowedStylistIds?.size === 0) {
      throw new HTTPException(409, { message: 'no_combo_stylist' });
    }

    if (body.preferredStylistId) {
      const [stylist, assignments] = await Promise.all([
        db.query.stylists.findFirst({
          where: and(
            eq(stylists.id, body.preferredStylistId),
            eq(stylists.salonId, salon.id),
            eq(stylists.isActive, true),
          ),
        }),
        Promise.resolve(allowedStylistIds),
      ]);
      if (!stylist || (assignments !== null && !assignments.has(stylist.id))) {
        throw new HTTPException(404, { message: 'Stylist not available for service' });
      }
    }

    for (const date of dates) {
      const available = await getDayAvailability(
        salon,
        service,
        date,
        body.preferredStylistId ?? undefined,
        { durationMinutes: selection.durationMinutes, allowedStylistIds },
      );
      const matching = available.filter(
        (slot) =>
          (!body.timeFrom || slot.time >= body.timeFrom) &&
          (!body.timeTo || slot.time < body.timeTo),
      );
      if (matching.length > 0) {
        throw new HTTPException(409, { message: `slots_available:${date}` });
      }
    }

    const duplicateWhere = and(
      eq(waitlistEntries.salonId, salon.id),
      eq(waitlistEntries.serviceId, service.id),
      eq(waitlistEntries.customerId, customer.id),
      eq(waitlistEntries.date, body.date),
      body.preferredStylistId
        ? eq(waitlistEntries.preferredStylistId, body.preferredStylistId)
        : isNull(waitlistEntries.preferredStylistId),
      inArray(waitlistEntries.status, ['active', 'notified']),
    );
    const duplicate = await db.query.waitlistEntries.findFirst({ where: duplicateWhere });
    if (duplicate) {
      return c.json({
        waitlist: { id: duplicate.id, date: duplicate.date, status: duplicate.status },
        existing: true,
      });
    }

    const [aggregate] = await db
      .select({ total: count() })
      .from(waitlistEntries)
      .where(
        and(
          eq(waitlistEntries.customerId, customer.id),
          inArray(waitlistEntries.status, ['active', 'notified']),
          gte(waitlistEntries.date, utcToLocalDateString(new Date(), salon.timezone)),
        ),
      );
    if ((aggregate?.total ?? 0) >= 5) {
      throw new HTTPException(409, { message: 'too_many_waitlist_entries' });
    }

    try {
      const salonClient = await ensureSalonClient({
        salonId: salon.id,
        customerId: customer.id,
        name: customer.name ?? authUser.email?.split('@')[0] ?? 'Cliente',
        email: customer.email ?? authUser.email ?? null,
        phone: customer.phone,
        source: 'online',
      });
      const risk = await clientRiskProfile({
        salonId: salon.id,
        salonClientId: salonClient.id,
        customerId: customer.id,
      });
      const [entry] = await db
        .insert(waitlistEntries)
        .values({
          salonId: salon.id,
          serviceId: service.id,
          customerId: customer.id,
          preferredStylistId: body.preferredStylistId ?? null,
          optionIds: body.optionIds ?? [],
          date: body.date,
          dateTo,
          timeFrom: body.timeFrom ?? null,
          timeTo: body.timeTo ?? null,
          priorityScore: risk.completed * 10 - risk.score,
          customerLang: body.lang ?? 'es',
        })
        .returning();
      return c.json(
        {
          waitlist: entry
            ? { id: entry.id, date: entry.date, dateTo: entry.dateTo, status: entry.status }
            : null,
          existing: false,
        },
        201,
      );
    } catch (error) {
      if (pgErrorCode(error) !== '23505') throw error;
      const existing = await db.query.waitlistEntries.findFirst({ where: duplicateWhere });
      if (!existing) throw new HTTPException(409, { message: 'waitlist_conflict' });
      return c.json({
        waitlist: { id: existing.id, date: existing.date, status: existing.status },
        existing: true,
      });
    }
  })
  .get('/bookings/:token', async (c) => {
    const db = getDb();
    const row = await db.query.bookings.findFirst({
      where: eq(bookings.cancelToken, c.req.param('token')),
    });
    if (!row) throw new HTTPException(404, { message: 'Booking not found' });
    const [salon, service, stylist] = await Promise.all([
      db.query.salons.findFirst({ where: eq(salons.id, row.salonId) }),
      db.query.services.findFirst({ where: eq(services.id, row.serviceId) }),
      db.query.stylists.findFirst({ where: eq(stylists.id, row.stylistId) }),
    ]);
    return c.json({
      booking: {
        id: row.id,
        startsAt: row.startsAt,
        endsAt: row.endsAt,
        status: row.status,
        customerName: row.customerName,
        salon: salon
          ? {
              name: salon.name,
              slug: salon.slug,
              address: salon.address,
              phone: salon.phone,
              timezone: salon.timezone,
            }
          : null,
        service: service
          ? {
              name: row.serviceNameSnapshot || service.name,
              durationMinutes: row.durationMinutesSnapshot || service.durationMinutes,
              priceCents: row.priceCentsSnapshot,
            }
          : null,
        stylist: stylist ? { name: stylist.name } : null,
      },
    });
  })
  .post('/bookings/:token/cancel', async (c) => {
    const db = getDb();
    const row = await db.query.bookings.findFirst({
      where: eq(bookings.cancelToken, c.req.param('token')),
    });
    if (!row) throw new HTTPException(404, { message: 'Booking not found' });
    const authUser = await authUserFromHeader(c.req.header('authorization'));
    if (!authUser) throw new HTTPException(401, { message: 'login_required' });
    const customer = await ensureCustomer(authUser.id, { email: authUser.email ?? null });
    if (!row.customerId || row.customerId !== customer.id) {
      throw new HTTPException(404, { message: 'Booking not found' });
    }
    if (row.status === 'cancelled') return c.json({ status: 'cancelled' });
    if (row.status !== 'confirmed') {
      throw new HTTPException(409, { message: 'booking_not_confirmed' });
    }
    const [salon, stylist, service] = await Promise.all([
      db.query.salons.findFirst({ where: eq(salons.id, row.salonId) }),
      db.query.stylists.findFirst({ where: eq(stylists.id, row.stylistId) }),
      db.query.services.findFirst({ where: eq(services.id, row.serviceId) }),
    ]);
    if (!salon || !stylist || !service) {
      throw new HTTPException(404, { message: 'Booking context not found' });
    }
    if (
      !customerModificationPolicy(
        salon,
        stylist,
        row.startsAt,
        new Date(),
        service.minCancellationHours,
      ).allowed
    ) {
      throw new HTTPException(409, { message: 'modification_window_closed' });
    }
    const [cancelled] = await db
      .update(bookings)
      .set({
        status: 'cancelled',
        cancelledBy: 'customer',
        cancelledAt: new Date(),
        reminderStatus: 'cancelled',
        reminderClaimedAt: null,
        reminderNextAttemptAt: null,
      })
      .where(and(eq(bookings.id, row.id), eq(bookings.status, 'confirmed')))
      .returning({ id: bookings.id });
    if (!cancelled) throw new HTTPException(409, { message: 'booking_not_confirmed' });
    void notifyWaitlistForFreedBooking(row).catch((error) =>
      console.error('[waitlist] public cancellation', error),
    );
    return c.json({ status: 'cancelled' });
  });
