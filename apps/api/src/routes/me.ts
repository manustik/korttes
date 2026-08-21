import { zValidator } from '@hono/zod-validator';
import {
  bookings,
  getDb,
  reviews,
  salons,
  serviceStylists,
  services,
  stylists,
  waitlistEntries,
  workers,
} from '@korttes/db';
import {
  BOOKING_MAX_DAYS_AHEAD,
  dateSchema,
  localToUtcIso,
  MINUTES_IN_DAY,
  timeStringToMinutes,
  utcToLocalDateString,
} from '@korttes/shared';
import { and, asc, count, desc, eq, gte, inArray, lt, ne, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { getDayAvailability, pgErrorCode } from '../lib/booking.js';
import { customerModificationPolicy } from '../lib/booking-policy.js';
import { ensureCustomer } from '../lib/customer.js';
import { loyaltyStatus } from '../lib/loyalty.js';
import { formatWhen, sendPush } from '../lib/push.js';
import { completeWaitlistForBooking, notifyWaitlistForFreedBooking } from '../lib/waitlist.js';
import { type AuthVariables, requireAuth } from '../middleware/auth.js';

const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const cancellationSchema = z.object({
  reason: z.string().trim().min(2).max(280).optional().nullable(),
});

function isActiveSalon(salon: typeof salons.$inferSelect): boolean {
  return (
    salon.subscriptionStatus === 'active' &&
    salon.currentPeriodEnd !== null &&
    salon.currentPeriodEnd > new Date() &&
    salon.isPublic
  );
}

function assertRescheduleDate(
  date: string,
  salon: typeof salons.$inferSelect,
  advanceDays = BOOKING_MAX_DAYS_AHEAD,
) {
  const today = utcToLocalDateString(new Date(), salon.timezone);
  const max = new Date();
  max.setDate(max.getDate() + Math.min(BOOKING_MAX_DAYS_AHEAD, advanceDays));
  const maxDate = utcToLocalDateString(max, salon.timezone);
  if (date < today || date > maxDate) {
    throw new HTTPException(400, { message: 'date_out_of_range' });
  }
  if (!salon.allowSameDay && date === today) {
    throw new HTTPException(400, { message: 'no_same_day' });
  }
}

/** Customer-facing account routes. Any authenticated user is a customer here. */
export const meRoutes = new Hono<{ Variables: AuthVariables }>()
  .use('*', requireAuth)
  .get('/', async (c) => {
    const customer = await ensureCustomer(c.get('authUserId'), { email: c.get('authEmail') });
    return c.json({
      customer: {
        id: customer.id,
        name: customer.name,
        email: customer.email,
        phone: customer.phone,
      },
    });
  })
  .get('/bookings', async (c) => {
    const db = getDb();
    const customer = await ensureCustomer(c.get('authUserId'), { email: c.get('authEmail') });

    const rows = await db.query.bookings.findMany({
      where: eq(bookings.customerId, customer.id),
      orderBy: [desc(bookings.startsAt)],
    });
    if (rows.length === 0) return c.json({ bookings: [] });

    // Batch-hydrate the related salon / service / stylist for the listing.
    const salonIds = [...new Set(rows.map((r) => r.salonId))];
    const serviceIds = [...new Set(rows.map((r) => r.serviceId))];
    const stylistIds = [...new Set(rows.map((r) => r.stylistId))];
    const [salonRows, serviceRows, stylistRows] = await Promise.all([
      db.query.salons.findMany({ where: inArray(salons.id, salonIds) }),
      db.query.services.findMany({ where: inArray(services.id, serviceIds) }),
      db.query.stylists.findMany({ where: inArray(stylists.id, stylistIds) }),
    ]);
    const reviewedRows = await db
      .select({ bookingId: reviews.bookingId })
      .from(reviews)
      .where(eq(reviews.customerId, customer.id));
    const reviewed = new Set(reviewedRows.map((r) => r.bookingId));
    const salonById = new Map(salonRows.map((s) => [s.id, s]));
    const serviceById = new Map(serviceRows.map((s) => [s.id, s]));
    const stylistById = new Map(stylistRows.map((s) => [s.id, s]));

    return c.json({
      bookings: rows.map((r) => {
        const salon = salonById.get(r.salonId);
        const service = serviceById.get(r.serviceId);
        const stylist = stylistById.get(r.stylistId);
        const policy = salon ? customerModificationPolicy(salon, stylist, r.startsAt) : null;
        return {
          id: r.id,
          startsAt: r.startsAt,
          endsAt: r.endsAt,
          status: r.status,
          cancellationReason: r.cancellationReason,
          cancelledBy: r.cancelledBy,
          cancelledAt: r.cancelledAt,
          cancelToken: r.cancelToken,
          reviewed: reviewed.has(r.id),
          modificationDeadline: policy?.deadline ?? null,
          minCancellationHours: policy?.minCancellationHours ?? null,
          canCancel: Boolean(policy?.allowed && r.status === 'confirmed'),
          canReschedule: Boolean(
            policy?.allowed &&
              r.status === 'confirmed' &&
              salon?.allowCustomerReschedule &&
              salon &&
              isActiveSalon(salon),
          ),
          salon: salon
            ? {
                name: salon.name,
                slug: salon.slug,
                address: salon.address,
                phone: salon.phone,
                timezone: salon.timezone,
                googleReviewUrl: salon.googleReviewUrl,
              }
            : null,
          service: service
            ? {
                name: service.name,
                durationMinutes: service.durationMinutes,
                priceCents: service.priceCents,
              }
            : null,
          stylist: stylist ? { id: stylist.id, name: stylist.name } : null,
        };
      }),
    });
  })
  .get('/waitlist', async (c) => {
    const db = getDb();
    const customer = await ensureCustomer(c.get('authUserId'), { email: c.get('authEmail') });
    const entries = await db.query.waitlistEntries.findMany({
      where: and(
        eq(waitlistEntries.customerId, customer.id),
        inArray(waitlistEntries.status, ['active', 'notified']),
      ),
      orderBy: [asc(waitlistEntries.date), asc(waitlistEntries.createdAt)],
    });
    if (entries.length === 0) return c.json({ waitlist: [] });
    const preferredStylistIds = entries
      .map((entry) => entry.preferredStylistId)
      .filter((id): id is string => Boolean(id));

    const [salonRows, serviceRows, stylistRows] = await Promise.all([
      db.query.salons.findMany({
        where: inArray(salons.id, [...new Set(entries.map((entry) => entry.salonId))]),
      }),
      db.query.services.findMany({
        where: inArray(services.id, [...new Set(entries.map((entry) => entry.serviceId))]),
      }),
      preferredStylistIds.length > 0
        ? db.query.stylists.findMany({
            where: inArray(stylists.id, preferredStylistIds),
          })
        : Promise.resolve([]),
    ]);
    const salonById = new Map(salonRows.map((salon) => [salon.id, salon]));
    const serviceById = new Map(serviceRows.map((service) => [service.id, service]));
    const stylistById = new Map(stylistRows.map((stylist) => [stylist.id, stylist]));
    const expiredIds = entries
      .filter((entry) => {
        const salon = salonById.get(entry.salonId);
        return !salon || entry.date < utcToLocalDateString(new Date(), salon.timezone);
      })
      .map((entry) => entry.id);
    if (expiredIds.length > 0) {
      await db
        .update(waitlistEntries)
        .set({ status: 'expired', updatedAt: new Date() })
        .where(inArray(waitlistEntries.id, expiredIds));
    }
    const expired = new Set(expiredIds);
    return c.json({
      waitlist: entries
        .filter((entry) => !expired.has(entry.id))
        .map((entry) => {
          const salon = salonById.get(entry.salonId);
          const service = serviceById.get(entry.serviceId);
          const stylist = entry.preferredStylistId
            ? stylistById.get(entry.preferredStylistId)
            : null;
          return {
            id: entry.id,
            date: entry.date,
            status: entry.status,
            notifiedAt: entry.notifiedAt,
            salon: salon ? { name: salon.name, slug: salon.slug, timezone: salon.timezone } : null,
            service: service ? { id: service.id, name: service.name } : null,
            stylist: stylist ? { id: stylist.id, name: stylist.name } : null,
          };
        }),
    });
  })
  .delete('/waitlist/:id', async (c) => {
    const db = getDb();
    const customer = await ensureCustomer(c.get('authUserId'), { email: c.get('authEmail') });
    const [cancelled] = await db
      .update(waitlistEntries)
      .set({ status: 'cancelled', updatedAt: new Date() })
      .where(
        and(
          eq(waitlistEntries.id, c.req.param('id')),
          eq(waitlistEntries.customerId, customer.id),
          inArray(waitlistEntries.status, ['active', 'notified']),
        ),
      )
      .returning({ id: waitlistEntries.id });
    if (!cancelled) throw new HTTPException(404, { message: 'Waitlist entry not found' });
    return c.json({ cancelled: true });
  })
  .get(
    '/bookings/:id/reschedule',
    zValidator('query', z.object({ date: dateSchema })),
    async (c) => {
      const db = getDb();
      const customer = await ensureCustomer(c.get('authUserId'), { email: c.get('authEmail') });
      const booking = await db.query.bookings.findFirst({
        where: and(eq(bookings.id, c.req.param('id')), eq(bookings.customerId, customer.id)),
      });
      if (!booking) throw new HTTPException(404, { message: 'Booking not found' });
      if (booking.status !== 'confirmed') {
        throw new HTTPException(409, { message: 'booking_not_confirmed' });
      }

      const [salon, service, currentStylist] = await Promise.all([
        db.query.salons.findFirst({ where: eq(salons.id, booking.salonId) }),
        db.query.services.findFirst({ where: eq(services.id, booking.serviceId) }),
        db.query.stylists.findFirst({ where: eq(stylists.id, booking.stylistId) }),
      ]);
      if (!salon || !service || !currentStylist) {
        throw new HTTPException(404, { message: 'Booking context not found' });
      }
      if (!isActiveSalon(salon)) {
        throw new HTTPException(409, { message: 'salon_not_available' });
      }
      if (!salon.allowCustomerReschedule) {
        throw new HTTPException(403, { message: 'reschedule_disabled' });
      }
      const policy = customerModificationPolicy(salon, currentStylist, booking.startsAt);
      if (!policy.allowed) {
        throw new HTTPException(409, { message: 'modification_window_closed' });
      }

      const { date } = c.req.valid('query');
      assertRescheduleDate(date, salon);
      const [allStylists, assignments] = await Promise.all([
        db.query.stylists.findMany({
          where: and(eq(stylists.salonId, salon.id), eq(stylists.isActive, true)),
          orderBy: [asc(stylists.sortOrder), asc(stylists.createdAt)],
        }),
        db
          .select({ stylistId: serviceStylists.stylistId })
          .from(serviceStylists)
          .where(eq(serviceStylists.serviceId, service.id)),
      ]);
      const assigned = assignments.length ? new Set(assignments.map((row) => row.stylistId)) : null;
      const eligibleStylists = allStylists.filter((stylist) => {
        if (assigned && !assigned.has(stylist.id)) return false;
        if (stylist.bookingAdvanceDays == null) return true;
        try {
          assertRescheduleDate(date, salon, stylist.bookingAdvanceDays);
          return true;
        } catch {
          return false;
        }
      });
      const eligibleIds = new Set(eligibleStylists.map((stylist) => stylist.id));
      const slots = (
        await getDayAvailability(salon, service, date, undefined, {
          excludeBookingId: booking.id,
        })
      )
        .map((slot) => ({
          ...slot,
          stylistIds: slot.stylistIds.filter((id) => eligibleIds.has(id)),
        }))
        .filter((slot) => slot.stylistIds.length > 0);

      return c.json({
        date,
        booking: {
          id: booking.id,
          startsAt: booking.startsAt,
          endsAt: booking.endsAt,
        },
        salon: { name: salon.name, timezone: salon.timezone },
        service: {
          name: service.name,
          durationMinutes: service.durationMinutes,
          priceCents: service.priceCents,
        },
        stylists: eligibleStylists.map((stylist) => ({ id: stylist.id, name: stylist.name })),
        slots,
      });
    },
  )
  .post(
    '/bookings/:id/reschedule',
    zValidator(
      'json',
      z.object({ date: dateSchema, time: timeSchema, stylistId: z.string().uuid() }),
    ),
    async (c) => {
      const db = getDb();
      const customer = await ensureCustomer(c.get('authUserId'), { email: c.get('authEmail') });
      const existing = await db.query.bookings.findFirst({
        where: and(eq(bookings.id, c.req.param('id')), eq(bookings.customerId, customer.id)),
      });
      if (!existing) throw new HTTPException(404, { message: 'Booking not found' });
      if (existing.status !== 'confirmed') {
        throw new HTTPException(409, { message: 'booking_not_confirmed' });
      }

      const body = c.req.valid('json');
      const [salon, service, currentStylist, targetStylist] = await Promise.all([
        db.query.salons.findFirst({ where: eq(salons.id, existing.salonId) }),
        db.query.services.findFirst({ where: eq(services.id, existing.serviceId) }),
        db.query.stylists.findFirst({ where: eq(stylists.id, existing.stylistId) }),
        db.query.stylists.findFirst({
          where: and(
            eq(stylists.id, body.stylistId),
            eq(stylists.salonId, existing.salonId),
            eq(stylists.isActive, true),
          ),
        }),
      ]);
      if (!salon || !service || !currentStylist || !targetStylist) {
        throw new HTTPException(404, { message: 'Booking context not found' });
      }
      if (!isActiveSalon(salon)) {
        throw new HTTPException(409, { message: 'salon_not_available' });
      }
      if (!salon.allowCustomerReschedule) {
        throw new HTTPException(403, { message: 'reschedule_disabled' });
      }
      if (!customerModificationPolicy(salon, currentStylist, existing.startsAt).allowed) {
        throw new HTTPException(409, { message: 'modification_window_closed' });
      }
      assertRescheduleDate(body.date, salon, targetStylist.bookingAdvanceDays ?? undefined);

      const slots = await getDayAvailability(salon, service, body.date, targetStylist.id, {
        excludeBookingId: existing.id,
      });
      if (!slots.some((slot) => slot.time === body.time)) {
        throw new HTTPException(409, { message: 'slot_taken' });
      }

      if (targetStylist.maxCustomerBookingsPerDay != null) {
        const from = new Date(localToUtcIso(body.date, 0, salon.timezone));
        const to = new Date(localToUtcIso(body.date, MINUTES_IN_DAY, salon.timezone));
        const [aggregate] = await db
          .select({ total: count() })
          .from(bookings)
          .where(
            and(
              eq(bookings.customerId, customer.id),
              eq(bookings.stylistId, targetStylist.id),
              eq(bookings.status, 'confirmed'),
              ne(bookings.id, existing.id),
              gte(bookings.startsAt, from),
              lt(bookings.startsAt, to),
            ),
          );
        if ((aggregate?.total ?? 0) >= targetStylist.maxCustomerBookingsPerDay) {
          throw new HTTPException(409, { message: 'stylist_daily_limit' });
        }
      }

      const startMinutes = timeStringToMinutes(body.time);
      const startsAt = new Date(localToUtcIso(body.date, startMinutes, salon.timezone));
      const endsAt = new Date(
        localToUtcIso(body.date, startMinutes + service.durationMinutes, salon.timezone),
      );
      try {
        const [updated] = await db
          .update(bookings)
          .set({
            startsAt,
            endsAt,
            stylistId: targetStylist.id,
            reminderSentAt: null,
            reminderStatus: 'pending',
            reminderAttempts: 0,
            reminderNextAttemptAt: null,
            reminderClaimedAt: null,
            reminderLastError: null,
          })
          .where(and(eq(bookings.id, existing.id), eq(bookings.status, 'confirmed')))
          .returning();
        if (!updated) throw new HTTPException(409, { message: 'booking_not_confirmed' });
        await completeWaitlistForBooking(updated);
        void notifyWaitlistForFreedBooking(existing).catch((error) =>
          console.error('[waitlist] customer reschedule', error),
        );

        const when = formatWhen(updated.startsAt, salon.timezone);
        const previousWhen = formatWhen(existing.startsAt, salon.timezone);
        const summary = `${customer.name ?? existing.customerName}\n${service.name} · ${previousWhen} → ${when}`;
        void sendPush(salon.authUserId, {
          title: 'Cita reprogramada',
          body: summary,
          url: '/panel',
        }).catch((error) => console.error('[push] customer reschedule owner', error));
        if (targetStylist.workerId && targetStylist.notifyNewBooking) {
          void (async () => {
            const worker = await db.query.workers.findFirst({
              where: eq(workers.id, targetStylist.workerId as string),
            });
            if (worker) {
              await sendPush(worker.authUserId, {
                title: 'Cita reprogramada',
                body: summary,
                url: '/trabajador',
              });
            }
          })().catch((error) => console.error('[push] customer reschedule worker', error));
        }
        return c.json({ booking: updated });
      } catch (error) {
        if (pgErrorCode(error) === '23P01') {
          throw new HTTPException(409, { message: 'slot_taken' });
        }
        throw error;
      }
    },
  )
  .post(
    '/reviews',
    zValidator(
      'json',
      z.object({
        bookingId: z.string().uuid(),
        rating: z.number().int().min(1).max(5),
        comment: z.string().trim().max(500).optional().nullable(),
      }),
    ),
    async (c) => {
      const db = getDb();
      const customer = await ensureCustomer(c.get('authUserId'), { email: c.get('authEmail') });
      const body = c.req.valid('json');
      const booking = await db.query.bookings.findFirst({ where: eq(bookings.id, body.bookingId) });
      if (!booking || booking.customerId !== customer.id) {
        throw new HTTPException(404, { message: 'Booking not found' });
      }
      if (!(booking.status === 'confirmed' && booking.startsAt.getTime() < Date.now())) {
        throw new HTTPException(400, { message: 'not_completed' });
      }
      try {
        await db.insert(reviews).values({
          salonId: booking.salonId,
          customerId: customer.id,
          bookingId: booking.id,
          rating: body.rating,
          comment: body.comment?.trim() || null,
        });
      } catch (err) {
        if (pgErrorCode(err) === '23505') throw new HTTPException(409, { message: 'already' });
        throw err;
      }
      return c.json({ ok: true });
    },
  )
  .get('/rebook', async (c) => {
    const db = getDb();
    const customer = await ensureCustomer(c.get('authUserId'), { email: c.get('authEmail') });
    const now = new Date();
    const lastVisits = await db
      .select({ salonId: bookings.salonId, lastVisit: sql<string>`max(${bookings.startsAt})` })
      .from(bookings)
      .where(
        and(
          eq(bookings.customerId, customer.id),
          eq(bookings.status, 'confirmed'),
          lt(bookings.startsAt, now),
        ),
      )
      .groupBy(bookings.salonId);
    if (lastVisits.length === 0) return c.json({ rebook: [] });

    const future = await db
      .selectDistinct({ salonId: bookings.salonId })
      .from(bookings)
      .where(
        and(
          eq(bookings.customerId, customer.id),
          eq(bookings.status, 'confirmed'),
          gte(bookings.startsAt, now),
        ),
      );
    const futureSet = new Set(future.map((f) => f.salonId));
    const salonRows = await db.query.salons.findMany({
      where: inArray(
        salons.id,
        lastVisits.map((v) => v.salonId),
      ),
    });
    const byId = new Map(salonRows.map((s) => [s.id, s]));

    const rebook = [];
    for (const v of lastVisits) {
      const salon = byId.get(v.salonId);
      if (!salon?.rebookIntervalWeeks || futureSet.has(v.salonId)) continue;
      const cutoff = new Date(Date.now() - salon.rebookIntervalWeeks * 7 * 86400000);
      if (new Date(v.lastVisit) >= cutoff) continue;
      const weeksAgo = Math.floor((Date.now() - new Date(v.lastVisit).getTime()) / (7 * 86400000));
      rebook.push({ salonName: salon.name, salonSlug: salon.slug, weeksAgo });
    }
    return c.json({ rebook });
  })
  .get('/loyalty', async (c) => {
    const db = getDb();
    const customer = await ensureCustomer(c.get('authUserId'), { email: c.get('authEmail') });
    // Salons where this customer has booked and loyalty is enabled.
    const salonRows = await db
      .selectDistinct({
        id: salons.id,
        name: salons.name,
        slug: salons.slug,
        threshold: salons.loyaltyThreshold,
        reward: salons.loyaltyReward,
      })
      .from(bookings)
      .innerJoin(salons, eq(bookings.salonId, salons.id))
      .where(and(eq(bookings.customerId, customer.id), eq(salons.loyaltyEnabled, true)));

    const loyalty = [];
    for (const s of salonRows) {
      if (!s.threshold) continue;
      const status = await loyaltyStatus(s.id, customer.id, s.threshold);
      if (status.visits === 0) continue;
      loyalty.push({
        salonName: s.name,
        salonSlug: s.slug,
        threshold: s.threshold,
        reward: s.reward,
        visits: status.visits,
        redeemed: status.redeemed,
        rewardsAvailable: status.rewardsAvailable,
      });
    }
    return c.json({ loyalty });
  })
  .post('/bookings/:id/cancel', zValidator('json', cancellationSchema), async (c) => {
    const db = getDb();
    const customer = await ensureCustomer(c.get('authUserId'), { email: c.get('authEmail') });
    const row = await db.query.bookings.findFirst({
      where: eq(bookings.id, c.req.param('id')),
    });
    if (!row || row.customerId !== customer.id) {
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
    const reason = c.req.valid('json').reason?.trim() || null;
    const [cancelled] = await db
      .update(bookings)
      .set({
        status: 'cancelled',
        cancellationReason: reason,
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
      console.error('[waitlist] customer cancellation', error),
    );

    // Notify the salon owner that the customer cancelled.
    const body = `${customer.name ?? 'Un cliente'}\n${formatWhen(row.startsAt, salon.timezone)} · cancelada${reason ? ` · ${reason}` : ''}`;
    void sendPush(salon.authUserId, {
      title: 'Reserva cancelada',
      body,
      url: '/panel',
    }).catch((err) => console.error('[push] customer cancel owner', err));
    if (stylist.workerId && stylist.notifyCancellation) {
      void (async () => {
        const worker = await db.query.workers.findFirst({
          where: eq(workers.id, stylist.workerId as string),
        });
        if (worker) {
          await sendPush(worker.authUserId, {
            title: 'Reserva cancelada',
            body,
            url: '/trabajador',
          });
        }
      })().catch((err) => console.error('[push] customer cancel worker', err));
    }

    return c.json({ status: 'cancelled' });
  });
