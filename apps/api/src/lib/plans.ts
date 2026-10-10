import { bookings, getDb, type Salon, stylists } from '@korttes/db';
import {
  bookingMonthRange,
  currentBookingMonth,
  FREE_MONTHLY_BOOKING_LIMIT,
  hasProPlan,
  type PlanSummary,
  salonPlan,
} from '@korttes/shared';
import { and, asc, count, eq, gte, lt, ne } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';

export async function freeProfessional(salon: Salon): Promise<string | null> {
  const rows = await getDb().query.stylists.findMany({
    where: and(eq(stylists.salonId, salon.id), eq(stylists.isActive, true)),
    orderBy: [asc(stylists.sortOrder), asc(stylists.createdAt), asc(stylists.id)],
  });
  return rows.find((row) => row.id === salon.freeStylistId)?.id ?? rows[0]?.id ?? null;
}

export async function planSummary(
  salon: Salon,
  month = currentBookingMonth(salon.timezone),
): Promise<PlanSummary> {
  const { from, to } = bookingMonthRange(month, salon.timezone);
  const [aggregate, professionals] = await Promise.all([
    getDb()
      .select({ used: count() })
      .from(bookings)
      .where(
        and(
          eq(bookings.salonId, salon.id),
          ne(bookings.status, 'cancelled'),
          gte(bookings.startsAt, from),
          lt(bookings.startsAt, to),
        ),
      ),
    getDb().query.stylists.findMany({
      where: and(eq(stylists.salonId, salon.id), eq(stylists.isActive, true)),
      orderBy: [asc(stylists.sortOrder), asc(stylists.createdAt), asc(stylists.id)],
    }),
  ]);
  const used = Number(aggregate[0]?.used ?? 0);
  const limit = hasProPlan(salon) ? null : FREE_MONTHLY_BOOKING_LIMIT;
  return {
    plan: salonPlan(salon),
    suspended: Boolean(salon.accessSuspended),
    month,
    used,
    limit,
    remaining: limit === null ? null : Math.max(0, limit - used),
    warning: limit === null || used < 25 ? 'none' : used >= limit ? 'limit_reached' : 'near_limit',
    freeStylistId:
      professionals.find((row) => row.id === salon.freeStylistId)?.id ??
      professionals[0]?.id ??
      null,
    professionals: professionals.map(({ id, name }) => ({ id, name })),
  };
}

/** Translate only our named database invariants; never expose arbitrary SQL errors. */
export function planDatabaseError(error: unknown): HTTPException | null {
  let value: unknown = error;
  for (let depth = 0; value && depth < 5; depth++) {
    const e = value as { message?: string; cause?: unknown };
    if (e.message === 'free_booking_limit')
      return new HTTPException(409, { message: 'free_booking_limit' });
    if (e.message === 'free_professional_limit')
      return new HTTPException(402, { message: 'free_professional_limit' });
    if (e.message === 'salon_suspended')
      return new HTTPException(403, { message: 'salon_suspended' });
    value = e.cause;
  }
  return null;
}
