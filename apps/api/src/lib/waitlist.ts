import { randomBytes } from 'node:crypto';
import {
  type Booking,
  customers,
  getDb,
  salons,
  services,
  slotHolds,
  waitlistEntries,
} from '@korttes/db';
import {
  hasProPlan,
  localToUtcIso,
  minutesToTimeString,
  timeStringToMinutes,
  utcToLocalDateString,
  utcToLocalMinutes,
} from '@korttes/shared';
import { and, asc, desc, eq, gt, gte, inArray, isNull, lte, or } from 'drizzle-orm';
import { getDayAvailability } from './booking.js';
import { sendPush } from './push.js';
import {
  allowedStylistsForSelection,
  resolveServiceSelection,
  ServiceSelectionError,
} from './service-selection.js';

type WaitlistBooking = Pick<
  Booking,
  'id' | 'salonId' | 'serviceId' | 'stylistId' | 'customerId' | 'startsAt'
> & { waitlistEntryId?: string | null };

/** Expire temporary claims and make their wait-list entries eligible again. */
export async function cleanupExpiredSlotHolds(now = new Date()): Promise<number> {
  const db = getDb();
  const expired = await db.query.slotHolds.findMany({ where: lte(slotHolds.expiresAt, now) });
  if (expired.length === 0) return 0;
  const entryIds = expired.map((hold) => hold.waitlistEntryId);
  await db.transaction(async (tx) => {
    await tx.delete(slotHolds).where(
      inArray(
        slotHolds.id,
        expired.map((hold) => hold.id),
      ),
    );
    await tx
      .update(waitlistEntries)
      .set({
        status: 'active',
        notifiedAt: null,
        offeredStartsAt: null,
        offeredStylistId: null,
        updatedAt: now,
      })
      .where(and(inArray(waitlistEntries.id, entryIds), eq(waitlistEntries.status, 'notified')));
  });
  return expired.length;
}

/** Mark a customer's matching wait-list intent as fulfilled after they book. */
export async function completeWaitlistForBooking(booking: WaitlistBooking): Promise<void> {
  if (!booking.customerId) return;
  const db = getDb();
  if (booking.waitlistEntryId) {
    await db.transaction(async (tx) => {
      await tx
        .update(waitlistEntries)
        .set({ status: 'booked', updatedAt: new Date() })
        .where(
          and(
            eq(waitlistEntries.id, booking.waitlistEntryId as string),
            eq(waitlistEntries.customerId, booking.customerId as string),
          ),
        );
      await tx
        .delete(slotHolds)
        .where(eq(slotHolds.waitlistEntryId, booking.waitlistEntryId as string));
    });
    return;
  }

  const salon = await db.query.salons.findFirst({ where: eq(salons.id, booking.salonId) });
  if (!salon) return;
  const date = utcToLocalDateString(booking.startsAt, salon.timezone);
  const time = minutesToTimeString(utcToLocalMinutes(booking.startsAt, salon.timezone));
  await db
    .update(waitlistEntries)
    .set({ status: 'booked', updatedAt: new Date() })
    .where(
      and(
        eq(waitlistEntries.salonId, booking.salonId),
        eq(waitlistEntries.serviceId, booking.serviceId),
        eq(waitlistEntries.customerId, booking.customerId),
        lte(waitlistEntries.date, date),
        gte(waitlistEntries.dateTo, date),
        or(isNull(waitlistEntries.timeFrom), lte(waitlistEntries.timeFrom, time)),
        or(isNull(waitlistEntries.timeTo), gt(waitlistEntries.timeTo, time)),
        inArray(waitlistEntries.status, ['active', 'notified']),
        or(
          isNull(waitlistEntries.preferredStylistId),
          eq(waitlistEntries.preferredStylistId, booking.stylistId),
        ),
      ),
    );
}

/** Offer one released slot to the highest-priority compatible customer. */
export async function notifyWaitlistForFreedBooking(booking: WaitlistBooking): Promise<number> {
  const db = getDb();
  await cleanupExpiredSlotHolds();
  const [salon, service] = await Promise.all([
    db.query.salons.findFirst({ where: eq(salons.id, booking.salonId) }),
    db.query.services.findFirst({ where: eq(services.id, booking.serviceId) }),
  ]);
  if (!salon || !service || !hasProPlan(salon)) return 0;
  const date = utcToLocalDateString(booking.startsAt, salon.timezone);
  const time = minutesToTimeString(utcToLocalMinutes(booking.startsAt, salon.timezone));

  const candidates = await db
    .select({
      id: waitlistEntries.id,
      customerId: waitlistEntries.customerId,
      authUserId: customers.authUserId,
      lang: waitlistEntries.customerLang,
      optionIds: waitlistEntries.optionIds,
      preferredStylistId: waitlistEntries.preferredStylistId,
    })
    .from(waitlistEntries)
    .innerJoin(customers, eq(waitlistEntries.customerId, customers.id))
    .where(
      and(
        eq(waitlistEntries.salonId, booking.salonId),
        eq(waitlistEntries.serviceId, booking.serviceId),
        lte(waitlistEntries.date, date),
        gte(waitlistEntries.dateTo, date),
        or(isNull(waitlistEntries.timeFrom), lte(waitlistEntries.timeFrom, time)),
        or(isNull(waitlistEntries.timeTo), gt(waitlistEntries.timeTo, time)),
        eq(waitlistEntries.status, 'active'),
        or(
          isNull(waitlistEntries.preferredStylistId),
          eq(waitlistEntries.preferredStylistId, booking.stylistId),
        ),
      ),
    )
    .orderBy(desc(waitlistEntries.priorityScore), asc(waitlistEntries.createdAt))
    .limit(10);

  for (const candidate of candidates) {
    try {
      const selection = await resolveServiceSelection({
        salonId: salon.id,
        service,
        optionIds: candidate.optionIds,
        appointment: { date, time, timezone: salon.timezone },
      });
      const allowed = await allowedStylistsForSelection(selection.assignmentServiceIds);
      if (allowed && !allowed.has(booking.stylistId)) continue;
      const availability = await getDayAvailability(salon, service, date, booking.stylistId, {
        durationMinutes: selection.durationMinutes,
        allowedStylistIds: allowed,
      });
      if (!availability.some((slot) => slot.time === time)) continue;

      const token = randomBytes(24).toString('base64url');
      const startsAt = new Date(localToUtcIso(date, timeStringToMinutes(time), salon.timezone));
      const endsAt = new Date(startsAt.getTime() + selection.durationMinutes * 60 * 1000);
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
      const claimed = await db.transaction(async (tx) => {
        const [entry] = await tx
          .update(waitlistEntries)
          .set({
            status: 'notified',
            notifiedAt: new Date(),
            offeredStartsAt: startsAt,
            offeredStylistId: booking.stylistId,
            updatedAt: new Date(),
          })
          .where(and(eq(waitlistEntries.id, candidate.id), eq(waitlistEntries.status, 'active')))
          .returning({ id: waitlistEntries.id });
        if (!entry) return false;
        await tx.insert(slotHolds).values({
          token,
          waitlistEntryId: candidate.id,
          salonId: salon.id,
          serviceId: service.id,
          stylistId: booking.stylistId,
          customerId: candidate.customerId,
          startsAt,
          endsAt,
          expiresAt,
        });
        return true;
      });
      if (!claimed) continue;

      const query = new URLSearchParams({
        service: service.id,
        date,
        time,
        stylist: booking.stylistId,
        hold: token,
      });
      if (candidate.optionIds.length > 0) query.set('options', candidate.optionIds.join(','));
      const catalan = candidate.lang === 'ca';
      const result = await sendPush(candidate.authUserId, {
        title: catalan ? 'Tens un buit reservat' : 'Tienes un hueco reservado',
        body: catalan
          ? `${salon.name}\n${service.name} · ${time}. El guardem durant 10 minuts.`
          : `${salon.name}\n${service.name} · ${time}. Te lo guardamos durante 10 minutos.`,
        url: `/${salon.slug}?${query.toString()}`,
      });
      if (result.delivered > 0) return 1;

      await db.transaction(async (tx) => {
        await tx.delete(slotHolds).where(eq(slotHolds.token, token));
        await tx
          .update(waitlistEntries)
          .set({
            status: 'active',
            notifiedAt: null,
            offeredStartsAt: null,
            offeredStylistId: null,
            updatedAt: new Date(),
          })
          .where(eq(waitlistEntries.id, candidate.id));
      });
    } catch (error) {
      if (error instanceof ServiceSelectionError) continue;
      const code =
        (error as { cause?: { code?: string }; code?: string }).cause?.code ??
        (error as { code?: string }).code;
      if (code === '23505') continue;
      throw error;
    }
  }
  return 0;
}
