import { bookings, getDb, salons, services, stylists } from '@korttes/db';
import { and, eq, gt, isNotNull, isNull, lt, lte, sql } from 'drizzle-orm';
import { sendBookingReminderEmail } from './email.js';

const CHECK_INTERVAL_MS = 10 * 60 * 1000;
const REMINDER_WINDOW_HOURS = 24;
/** Skip the reminder for last-minute bookings — the confirmation just arrived. */
const MIN_AGE_HOURS = 2;

async function processDueReminders(): Promise<void> {
  const db = getDb();
  const now = new Date();
  const windowEnd = new Date(now.getTime() + REMINDER_WINDOW_HOURS * 60 * 60 * 1000);
  const maxCreatedAt = new Date(now.getTime() - MIN_AGE_HOURS * 60 * 60 * 1000);

  const due = await db
    .select({ booking: bookings, salon: salons, service: services, stylist: stylists })
    .from(bookings)
    .innerJoin(salons, eq(bookings.salonId, salons.id))
    .innerJoin(services, eq(bookings.serviceId, services.id))
    .innerJoin(stylists, eq(bookings.stylistId, stylists.id))
    .where(
      and(
        eq(bookings.status, 'confirmed'),
        isNotNull(bookings.customerEmail),
        isNull(bookings.reminderSentAt),
        gt(bookings.startsAt, now),
        lte(bookings.startsAt, windowEnd),
        lt(bookings.createdAt, maxCreatedAt),
      ),
    )
    .limit(100);

  for (const { booking, salon, service, stylist } of due) {
    // Claim first (conditional update) so concurrent ticks never double-send.
    const claimed = await db
      .update(bookings)
      .set({ reminderSentAt: sql`now()` })
      .where(and(eq(bookings.id, booking.id), isNull(bookings.reminderSentAt)))
      .returning({ id: bookings.id });
    if (claimed.length === 0) continue;

    try {
      await sendBookingReminderEmail({ booking, salon, service, stylist });
      console.log(`[reminders] sent for booking ${booking.id}`);
    } catch (err) {
      // Release the claim so the next tick retries.
      await db.update(bookings).set({ reminderSentAt: null }).where(eq(bookings.id, booking.id));
      console.error(`[reminders] failed for booking ${booking.id}`, err);
    }
  }
}

export function startReminderLoop(): void {
  const tick = () => processDueReminders().catch((err) => console.error('[reminders]', err));
  tick();
  setInterval(tick, CHECK_INTERVAL_MS);
  console.log(`[reminders] loop started (every ${CHECK_INTERVAL_MS / 60000} min)`);
}
