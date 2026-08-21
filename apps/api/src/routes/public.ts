import { zValidator } from '@hono/zod-validator';
import {
  bookings,
  getDb,
  openingHours,
  salonBlocks,
  salonClosures,
  salons,
  serviceStylists,
  services,
  stylists,
  waitlistEntries,
  workers,
} from '@korttes/db';
import {
  availabilityQuerySchema,
  BOOKING_MAX_DAYS_AHEAD,
  createBookingSchema,
  utcToLocalDateString,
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
import { formatWhen, sendPush } from '../lib/push.js';
import { completeWaitlistForBooking, notifyWaitlistForFreedBooking } from '../lib/waitlist.js';
import { assertRateLimit } from '../middleware/rate-limit.js';

async function getSalonBySlug(slug: string) {
  const db = getDb();
  const salon = await db.query.salons.findFirst({ where: eq(salons.slug, slug) });
  if (!salon) throw new HTTPException(404, { message: 'Salon not found' });
  // Public booking link only works while subscribed AND not manually hidden.
  if (
    salon.subscriptionStatus !== 'active' ||
    !salon.currentPeriodEnd ||
    salon.currentPeriodEnd <= new Date() ||
    !salon.isPublic
  ) {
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
    const closures = await db.query.salonClosures.findMany({
      where: and(eq(salonClosures.salonId, salon.id), gte(salonClosures.date, today)),
    });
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
      },
      closedDates: closures.map((cl) => cl.date),
      services: salonServices.map((s) => ({
        id: s.id,
        name: s.name,
        durationMinutes: s.durationMinutes,
        priceCents: s.priceCents,
      })),
      stylists: salonStylists.map((s) => ({ id: s.id, name: s.name })),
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
    const { serviceId, date, stylistId } = c.req.valid('query');
    assertBookableDate(date, salon.timezone);

    const service = await db.query.services.findFirst({
      where: and(eq(services.id, serviceId), eq(services.salonId, salon.id)),
    });
    if (!service) throw new HTTPException(404, { message: 'Service not found' });

    const slots = await getDayAvailability(salon, service, date, stylistId);
    return c.json({ date, slots });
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
      name: body.customerName,
      phone: body.customerPhone,
    });
    const customerId = customer.id;

    // ── Protection (anti-abuse), configured per salon ──
    const [blocked] = await db
      .select({ id: salonBlocks.id })
      .from(salonBlocks)
      .where(and(eq(salonBlocks.salonId, salon.id), eq(salonBlocks.customerId, customerId)))
      .limit(1);
    if (blocked) {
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
      const booking = await createBooking({
        salon,
        service,
        dateStr: body.date,
        time: body.time,
        stylistId: body.stylistId ?? null,
        customerName: body.customerName,
        customerPhone: body.customerPhone,
        customerEmail: body.customerEmail ?? null,
        customerLang: body.lang ?? 'es',
        customerId,
      });
      await completeWaitlistForBooking(booking);

      // Notify the salon owner (and the assigned worker, if linked). Fire-and-
      // forget: a push failure must never break the booking.
      void (async () => {
        const when = formatWhen(booking.startsAt, salon.timezone);
        const summary = `${body.customerName}\n${service.name} · ${when}`;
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

      return c.json(
        {
          booking: {
            id: booking.id,
            startsAt: booking.startsAt,
            endsAt: booking.endsAt,
            status: booking.status,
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
      throw err;
    }
  })
  .post('/waitlist', zValidator('json', waitlistJoinSchema), async (c) => {
    const db = getDb();
    const body = c.req.valid('json');
    const salon = await getSalonBySlug(body.slug);
    assertBookableDate(body.date, salon.timezone);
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

    if (body.preferredStylistId) {
      const [stylist, assignments] = await Promise.all([
        db.query.stylists.findFirst({
          where: and(
            eq(stylists.id, body.preferredStylistId),
            eq(stylists.salonId, salon.id),
            eq(stylists.isActive, true),
          ),
        }),
        db
          .select({ stylistId: serviceStylists.stylistId })
          .from(serviceStylists)
          .where(eq(serviceStylists.serviceId, service.id)),
      ]);
      if (
        !stylist ||
        (assignments.length > 0 &&
          !assignments.some((assignment) => assignment.stylistId === stylist.id))
      ) {
        throw new HTTPException(404, { message: 'Stylist not available for service' });
      }
    }

    const available = await getDayAvailability(
      salon,
      service,
      body.date,
      body.preferredStylistId ?? undefined,
    );
    if (available.length > 0) {
      throw new HTTPException(409, { message: 'slots_available' });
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
      const [entry] = await db
        .insert(waitlistEntries)
        .values({
          salonId: salon.id,
          serviceId: service.id,
          customerId: customer.id,
          preferredStylistId: body.preferredStylistId ?? null,
          date: body.date,
          customerLang: body.lang ?? 'es',
        })
        .returning();
      return c.json(
        {
          waitlist: entry ? { id: entry.id, date: entry.date, status: entry.status } : null,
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
              name: service.name,
              durationMinutes: service.durationMinutes,
              priceCents: service.priceCents,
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
    const [salon, stylist] = await Promise.all([
      db.query.salons.findFirst({ where: eq(salons.id, row.salonId) }),
      db.query.stylists.findFirst({ where: eq(stylists.id, row.stylistId) }),
    ]);
    if (!salon || !stylist) {
      throw new HTTPException(404, { message: 'Booking context not found' });
    }
    if (!customerModificationPolicy(salon, stylist, row.startsAt).allowed) {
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
