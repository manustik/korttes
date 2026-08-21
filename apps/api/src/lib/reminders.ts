import { bookings, customers, getDb, salons, services } from '@korttes/db';
import { env } from '@korttes/shared/env';
import { and, asc, eq, gt, isNotNull, isNull, lt, lte, or, sql } from 'drizzle-orm';
import { formatWhen, sendPush } from './push.js';

const BATCH_SIZE = 25;
const MIN_NOTICE_MS = 2 * 60 * 60 * 1000;
const REMINDER_WINDOW_MS = 24 * 60 * 60 * 1000;
const STALE_CLAIM_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 6;
const RETRY_MINUTES = [5, 15, 60, 180, 360] as const;

export interface ReminderBatchResult {
  claimed: number;
  sent: number;
  retried: number;
  skipped: number;
}

function claimable(now: Date, staleBefore: Date) {
  return or(
    eq(bookings.reminderStatus, 'pending'),
    and(
      eq(bookings.reminderStatus, 'failed'),
      or(isNull(bookings.reminderNextAttemptAt), lte(bookings.reminderNextAttemptAt, now)),
    ),
    and(
      eq(bookings.reminderStatus, 'sending'),
      or(isNull(bookings.reminderClaimedAt), lt(bookings.reminderClaimedAt, staleBefore)),
    ),
  );
}

async function markRetry(args: {
  bookingId: string;
  attempts: number;
  startsAt: Date;
  now: Date;
  reason: string;
}): Promise<'retried' | 'skipped'> {
  const db = getDb();
  const tooLate = args.startsAt.getTime() <= args.now.getTime() + MIN_NOTICE_MS;
  const exhausted = args.attempts >= MAX_ATTEMPTS;
  const reason = args.reason.slice(0, 500);

  if (tooLate || exhausted) {
    await db
      .update(bookings)
      .set({
        reminderStatus: 'skipped',
        reminderClaimedAt: null,
        reminderNextAttemptAt: null,
        reminderLastError: reason,
      })
      .where(and(eq(bookings.id, args.bookingId), eq(bookings.reminderStatus, 'sending')));
    return 'skipped';
  }

  const delayMinutes = RETRY_MINUTES[Math.min(args.attempts - 1, RETRY_MINUTES.length - 1)] ?? 360;
  await db
    .update(bookings)
    .set({
      reminderStatus: 'failed',
      reminderClaimedAt: null,
      reminderNextAttemptAt: new Date(args.now.getTime() + delayMinutes * 60_000),
      reminderLastError: reason,
    })
    .where(and(eq(bookings.id, args.bookingId), eq(bookings.reminderStatus, 'sending')));
  return 'retried';
}

/**
 * Claims due reminders atomically and persists every outcome. Multiple API
 * replicas may run this safely: only one can transition a row to `sending`.
 */
export async function processReminderBatch(now = new Date()): Promise<ReminderBatchResult> {
  const db = getDb();
  const minStart = new Date(now.getTime() + MIN_NOTICE_MS);
  const maxStart = new Date(now.getTime() + REMINDER_WINDOW_MS);
  const staleBefore = new Date(now.getTime() - STALE_CLAIM_MS);
  const result: ReminderBatchResult = { claimed: 0, sent: 0, retried: 0, skipped: 0 };

  const expired = await db
    .update(bookings)
    .set({
      reminderStatus: 'skipped',
      reminderClaimedAt: null,
      reminderNextAttemptAt: null,
      reminderLastError: 'too_late',
    })
    .where(
      and(
        eq(bookings.status, 'confirmed'),
        isNotNull(bookings.customerId),
        lte(bookings.startsAt, minStart),
        or(
          eq(bookings.reminderStatus, 'pending'),
          eq(bookings.reminderStatus, 'failed'),
          and(
            eq(bookings.reminderStatus, 'sending'),
            or(isNull(bookings.reminderClaimedAt), lt(bookings.reminderClaimedAt, staleBefore)),
          ),
        ),
      ),
    )
    .returning({ id: bookings.id });
  result.skipped += expired.length;

  const candidates = await db
    .select({ id: bookings.id })
    .from(bookings)
    .where(
      and(
        eq(bookings.status, 'confirmed'),
        isNotNull(bookings.customerId),
        gt(bookings.startsAt, minStart),
        lte(bookings.startsAt, maxStart),
        claimable(now, staleBefore),
      ),
    )
    .orderBy(asc(bookings.startsAt))
    .limit(BATCH_SIZE);

  for (const candidate of candidates) {
    const [claim] = await db
      .update(bookings)
      .set({
        reminderStatus: 'sending',
        reminderClaimedAt: now,
        reminderNextAttemptAt: null,
        reminderAttempts: sql`${bookings.reminderAttempts} + 1`,
      })
      .where(
        and(
          eq(bookings.id, candidate.id),
          eq(bookings.status, 'confirmed'),
          claimable(now, staleBefore),
        ),
      )
      .returning({
        id: bookings.id,
        startsAt: bookings.startsAt,
        attempts: bookings.reminderAttempts,
      });
    if (!claim) continue;
    result.claimed += 1;

    try {
      const [reminder] = await db
        .select({
          status: bookings.status,
          customerLang: bookings.customerLang,
          customerAuthUserId: customers.authUserId,
          salonName: salons.name,
          salonTimezone: salons.timezone,
          serviceName: services.name,
        })
        .from(bookings)
        .innerJoin(customers, eq(bookings.customerId, customers.id))
        .innerJoin(salons, eq(bookings.salonId, salons.id))
        .innerJoin(services, eq(bookings.serviceId, services.id))
        .where(eq(bookings.id, claim.id))
        .limit(1);

      if (reminder?.status !== 'confirmed') {
        await db
          .update(bookings)
          .set({
            reminderStatus: 'cancelled',
            reminderClaimedAt: null,
            reminderNextAttemptAt: null,
            reminderLastError: 'booking_not_confirmed',
          })
          .where(eq(bookings.id, claim.id));
        result.skipped += 1;
        continue;
      }

      const catalan = reminder.customerLang === 'ca';
      const delivery = await sendPush(reminder.customerAuthUserId, {
        title: catalan ? 'Recordatori de cita' : 'Recordatorio de cita',
        body: `${reminder.salonName}\n${reminder.serviceName} · ${formatWhen(
          claim.startsAt,
          reminder.salonTimezone,
          catalan ? 'ca-ES' : 'es-ES',
        )}`,
        url: '/mis-reservas',
      });

      if (delivery.delivered > 0) {
        await db
          .update(bookings)
          .set({
            reminderStatus: 'sent',
            reminderSentAt: now,
            reminderClaimedAt: null,
            reminderNextAttemptAt: null,
            reminderLastError: delivery.failed > 0 ? `partial_failure:${delivery.failed}` : null,
          })
          .where(
            and(
              eq(bookings.id, claim.id),
              eq(bookings.status, 'confirmed'),
              eq(bookings.reminderStatus, 'sending'),
            ),
          );
        result.sent += 1;
        continue;
      }

      const reason = !delivery.configured
        ? 'push_not_configured'
        : delivery.subscriptions === 0
          ? 'no_subscription'
          : 'delivery_failed';
      const outcome = await markRetry({
        bookingId: claim.id,
        attempts: claim.attempts,
        startsAt: claim.startsAt,
        now,
        reason,
      });
      result[outcome] += 1;
    } catch (error) {
      const outcome = await markRetry({
        bookingId: claim.id,
        attempts: claim.attempts,
        startsAt: claim.startsAt,
        now,
        reason: error instanceof Error ? error.message : 'unknown_error',
      });
      result[outcome] += 1;
    }
  }

  return result;
}

export function startReminderLoop(intervalMs = 60_000): () => void {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) {
    console.warn('[reminders] disabled — VAPID keys are not configured');
    return () => undefined;
  }

  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      const result = await processReminderBatch();
      if (result.claimed > 0 || result.skipped > 0) {
        console.log('[reminders] batch', result);
      }
    } catch (error) {
      console.error('[reminders] batch failed', error);
    } finally {
      running = false;
    }
  };

  void run();
  const timer = setInterval(() => void run(), intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
