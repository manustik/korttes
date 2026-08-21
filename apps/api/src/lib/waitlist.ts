import { type Booking, customers, getDb, salons, services, waitlistEntries } from '@korttes/db';
import { utcToLocalDateString } from '@korttes/shared';
import { and, asc, eq, inArray, isNull, lt, or } from 'drizzle-orm';
import { getDayAvailability } from './booking.js';
import { sendPush } from './push.js';

type WaitlistBooking = Pick<
  Booking,
  'id' | 'salonId' | 'serviceId' | 'stylistId' | 'customerId' | 'startsAt'
>;

/** Mark a customer's matching wait-list intent as fulfilled after they book. */
export async function completeWaitlistForBooking(booking: WaitlistBooking): Promise<void> {
  if (!booking.customerId) return;
  const db = getDb();
  const salon = await db.query.salons.findFirst({ where: eq(salons.id, booking.salonId) });
  if (!salon) return;
  const date = utcToLocalDateString(booking.startsAt, salon.timezone);
  await db
    .update(waitlistEntries)
    .set({ status: 'booked', updatedAt: new Date() })
    .where(
      and(
        eq(waitlistEntries.salonId, booking.salonId),
        eq(waitlistEntries.serviceId, booking.serviceId),
        eq(waitlistEntries.customerId, booking.customerId),
        eq(waitlistEntries.date, date),
        inArray(waitlistEntries.status, ['active', 'notified']),
        or(
          isNull(waitlistEntries.preferredStylistId),
          eq(waitlistEntries.preferredStylistId, booking.stylistId),
        ),
      ),
    );
}

/**
 * Notify the oldest compatible customers when a cancellation or reschedule
 * releases capacity. Claims are atomic so concurrent cancellations cannot send
 * the same alert twice. Entries without a reachable Push subscription remain
 * active and visible in the account.
 */
export async function notifyWaitlistForFreedBooking(booking: WaitlistBooking): Promise<number> {
  const db = getDb();
  const [salon, service] = await Promise.all([
    db.query.salons.findFirst({ where: eq(salons.id, booking.salonId) }),
    db.query.services.findFirst({ where: eq(services.id, booking.serviceId) }),
  ]);
  if (!salon || !service) return 0;
  const date = utcToLocalDateString(booking.startsAt, salon.timezone);

  // A cancellation may coincide with a closure, a time block or another
  // booking winning the slot. Never alert customers unless capacity exists now.
  const available = await getDayAvailability(salon, service, date);
  if (available.length === 0) return 0;

  // A notification does not reserve the slot. Re-arm old alerts so a customer
  // can be notified again after a later cancellation on the same day.
  const staleNotification = new Date(Date.now() - 30 * 60 * 1000);
  await db
    .update(waitlistEntries)
    .set({ status: 'active', notifiedAt: null, updatedAt: new Date() })
    .where(
      and(
        eq(waitlistEntries.salonId, booking.salonId),
        eq(waitlistEntries.serviceId, booking.serviceId),
        eq(waitlistEntries.date, date),
        eq(waitlistEntries.status, 'notified'),
        lt(waitlistEntries.notifiedAt, staleNotification),
      ),
    );
  const candidates = await db
    .select({
      id: waitlistEntries.id,
      authUserId: customers.authUserId,
      lang: waitlistEntries.customerLang,
      preferredStylistId: waitlistEntries.preferredStylistId,
    })
    .from(waitlistEntries)
    .innerJoin(customers, eq(waitlistEntries.customerId, customers.id))
    .where(
      and(
        eq(waitlistEntries.salonId, booking.salonId),
        eq(waitlistEntries.serviceId, booking.serviceId),
        eq(waitlistEntries.date, date),
        eq(waitlistEntries.status, 'active'),
        or(
          isNull(waitlistEntries.preferredStylistId),
          eq(waitlistEntries.preferredStylistId, booking.stylistId),
        ),
      ),
    )
    .orderBy(asc(waitlistEntries.createdAt))
    .limit(3);

  let notified = 0;
  for (const candidate of candidates) {
    if (
      candidate.preferredStylistId &&
      !available.some((slot) => slot.stylistIds.includes(candidate.preferredStylistId as string))
    ) {
      continue;
    }
    const now = new Date();
    const [claimed] = await db
      .update(waitlistEntries)
      .set({ status: 'notified', notifiedAt: now, updatedAt: now })
      .where(and(eq(waitlistEntries.id, candidate.id), eq(waitlistEntries.status, 'active')))
      .returning({ id: waitlistEntries.id });
    if (!claimed) continue;

    const catalan = candidate.lang === 'ca';
    const result = await sendPush(candidate.authUserId, {
      title: catalan ? 'S’ha alliberat un buit' : 'Se ha liberado un hueco',
      body: catalan
        ? `${salon.name}\n${service.name} · ${date}. Reserva’l abans que s’ocupi.`
        : `${salon.name}\n${service.name} · ${date}. Resérvalo antes de que se ocupe.`,
      url: `/${salon.slug}?service=${service.id}&date=${date}`,
    });
    if (result.delivered > 0) {
      notified += 1;
    } else {
      await db
        .update(waitlistEntries)
        .set({ status: 'active', notifiedAt: null, updatedAt: new Date() })
        .where(and(eq(waitlistEntries.id, candidate.id), eq(waitlistEntries.status, 'notified')));
    }
  }
  return notified;
}
