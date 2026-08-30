import { zValidator } from '@hono/zod-validator';
import {
  bookings,
  getDb,
  openingHours,
  salonClosures,
  services,
  stylistHours,
  stylists,
  teamLeaveRequests,
} from '@korttes/db';
import {
  dateSchema,
  localToUtcIso,
  localWeekday,
  timeStringToMinutes,
  utcToLocalDateString,
} from '@korttes/shared';
import { and, asc, eq, gte, lt, lte } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  requireActiveSubscription,
  requireAuth,
  requireSalon,
  type SalonVariables,
} from '../middleware/auth.js';

const app = new Hono<{ Variables: SalonVariables }>();
app.use('*', requireAuth);
app.use('*', requireSalon);
app.use('*', requireActiveSubscription);

function addDays(date: string, amount: number): string {
  const value = new Date(`${date}T12:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + amount);
  return value.toISOString().slice(0, 10);
}

function datesBetween(from: string, to: string): string[] {
  const dates: string[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) dates.push(date);
  return dates;
}

function monthKey(date: Date, timezone: string): string {
  return utcToLocalDateString(date, timezone).slice(0, 7);
}

function completed(row: { status: string; startsAt: Date }, now: Date): boolean {
  return row.status === 'completed' || (row.status === 'confirmed' && row.startsAt < now);
}

function minutesInSchedule(row: {
  opensAt: string;
  closesAt: string;
  breakStartsAt: string | null;
  breakEndsAt: string | null;
}): number {
  const open = timeStringToMinutes(row.opensAt);
  const close = timeStringToMinutes(row.closesAt);
  const breakMinutes =
    row.breakStartsAt && row.breakEndsAt
      ? Math.max(0, timeStringToMinutes(row.breakEndsAt) - timeStringToMinutes(row.breakStartsAt))
      : 0;
  return Math.max(0, close - open - breakMinutes);
}

const analyticsQuerySchema = z
  .object({
    from: dateSchema.optional(),
    to: dateSchema.optional(),
  })
  .refine((value) => !value.from || !value.to || value.to >= value.from, {
    path: ['to'],
    message: 'to must be on or after from',
  });

app.get('/analytics', zValidator('query', analyticsQuerySchema), async (c) => {
  const db = getDb();
  const salon = c.get('salon');
  const now = new Date();
  const query = c.req.valid('query');
  const today = utcToLocalDateString(now, salon.timezone);
  const to = query.to ?? today;
  const from = query.from ?? addDays(to, -29);
  if (datesBetween(from, to).length > 366) {
    return c.json({ error: 'range_too_large' }, 400);
  }
  const rangeStart = new Date(localToUtcIso(from, 0, salon.timezone));
  const rangeEnd = new Date(localToUtcIso(addDays(to, 1), 0, salon.timezone));

  const [rows, allClientRows, serviceRows, stylistRows, salonHours, staffHours, closures, leaves] =
    await Promise.all([
      db.query.bookings.findMany({
        where: and(
          eq(bookings.salonId, salon.id),
          gte(bookings.startsAt, rangeStart),
          lt(bookings.startsAt, rangeEnd),
        ),
        orderBy: [asc(bookings.startsAt)],
      }),
      db
        .select({
          id: bookings.id,
          salonClientId: bookings.salonClientId,
          startsAt: bookings.startsAt,
          status: bookings.status,
        })
        .from(bookings)
        .where(and(eq(bookings.salonId, salon.id), lt(bookings.startsAt, rangeEnd)))
        .orderBy(asc(bookings.startsAt)),
      db.query.services.findMany({ where: eq(services.salonId, salon.id) }),
      db.query.stylists.findMany({ where: eq(stylists.salonId, salon.id) }),
      db.query.openingHours.findMany({ where: eq(openingHours.salonId, salon.id) }),
      db
        .select()
        .from(stylistHours)
        .innerJoin(stylists, eq(stylists.id, stylistHours.stylistId))
        .where(eq(stylists.salonId, salon.id)),
      db.query.salonClosures.findMany({
        where: and(
          eq(salonClosures.salonId, salon.id),
          gte(salonClosures.date, from),
          lte(salonClosures.date, to),
        ),
      }),
      db.query.teamLeaveRequests.findMany({
        where: and(
          eq(teamLeaveRequests.salonId, salon.id),
          eq(teamLeaveRequests.status, 'approved'),
          lte(teamLeaveRequests.startsOn, to),
          gte(teamLeaveRequests.endsOn, from),
        ),
      }),
    ]);

  const servicesById = new Map(serviceRows.map((service) => [service.id, service]));
  const stylistsById = new Map(stylistRows.map((stylist) => [stylist.id, stylist]));
  const servicePerformance = new Map<
    string,
    {
      id: string;
      name: string;
      bookings: number;
      completed: number;
      cancelled: number;
      noShows: number;
      revenueCents: number;
      bookedMinutes: number;
    }
  >();
  const teamPerformance = new Map<
    string,
    {
      id: string;
      name: string;
      role: string;
      bookings: number;
      completed: number;
      cancelled: number;
      noShows: number;
      revenueCents: number;
      bookedMinutes: number;
      tipsCents: number;
      estimatedCommissionCents: number;
      targetCents: number | null;
    }
  >();
  const sourceMap = new Map<string, number>();
  const paymentMethodMap = new Map<string, number>();
  const dailyMap = new Map<
    string,
    { date: string; bookings: number; completed: number; revenueCents: number; noShows: number }
  >(
    datesBetween(from, to).map((date) => [
      date,
      { date, bookings: 0, completed: 0, revenueCents: 0, noShows: 0 },
    ]),
  );
  let completedCount = 0;
  let cancelledCount = 0;
  let noShowCount = 0;
  let bookedMinutes = 0;
  let revenueCents = 0;
  let collectedCents = 0;
  let tipsCents = 0;
  let leadMinutesTotal = 0;
  let recoveredBookings = 0;
  let recoveredRevenueCents = 0;
  let discountedBookings = 0;
  let discountsCents = 0;

  for (const row of rows) {
    const isCompleted = completed(row, now);
    const isCancelled = row.status === 'cancelled';
    const isNoShow = row.status === 'no_show';
    const occupied = !isCancelled;
    const rowMinutes = Math.max(
      0,
      row.durationMinutesSnapshot ||
        Math.round((row.endsAt.getTime() - row.startsAt.getTime()) / 60_000),
    );
    const date = utcToLocalDateString(row.startsAt, salon.timezone);
    const daily = dailyMap.get(date);
    if (daily) {
      if (!isCancelled) daily.bookings += 1;
      if (isCompleted) daily.completed += 1;
      if (isCompleted) daily.revenueCents += row.priceCentsSnapshot;
      if (isNoShow) daily.noShows += 1;
    }
    if (isCompleted) {
      completedCount += 1;
      revenueCents += row.priceCentsSnapshot;
      collectedCents += row.amountPaidCents;
      tipsCents += row.tipCents;
    }
    if (isCancelled) cancelledCount += 1;
    if (isNoShow) noShowCount += 1;
    if (occupied) bookedMinutes += rowMinutes;
    leadMinutesTotal += Math.max(0, (row.startsAt.getTime() - row.createdAt.getTime()) / 60_000);
    sourceMap.set(row.source, (sourceMap.get(row.source) ?? 0) + 1);
    if (row.paymentMethod) {
      paymentMethodMap.set(
        row.paymentMethod,
        (paymentMethodMap.get(row.paymentMethod) ?? 0) + row.amountPaidCents,
      );
    }
    if (row.waitlistEntryId || row.recoveredFromBookingId) {
      recoveredBookings += 1;
      if (isCompleted) recoveredRevenueCents += row.priceCentsSnapshot;
    }
    if (row.promotionId) {
      discountedBookings += 1;
      const original = servicesById.get(row.serviceId)?.priceCents ?? row.priceCentsSnapshot;
      discountsCents += Math.max(0, original - row.priceCentsSnapshot);
    }

    const service = servicesById.get(row.serviceId);
    const serviceStats = servicePerformance.get(row.serviceId) ?? {
      id: row.serviceId,
      name: row.serviceNameSnapshot || service?.name || 'Servicio eliminado',
      bookings: 0,
      completed: 0,
      cancelled: 0,
      noShows: 0,
      revenueCents: 0,
      bookedMinutes: 0,
    };
    serviceStats.bookings += 1;
    if (isCompleted) {
      serviceStats.completed += 1;
      serviceStats.revenueCents += row.priceCentsSnapshot;
    }
    if (isCancelled) serviceStats.cancelled += 1;
    if (isNoShow) serviceStats.noShows += 1;
    if (occupied) serviceStats.bookedMinutes += rowMinutes;
    servicePerformance.set(row.serviceId, serviceStats);

    const stylist = stylistsById.get(row.stylistId);
    const teamStats = teamPerformance.get(row.stylistId) ?? {
      id: row.stylistId,
      name: stylist?.name ?? 'Profesional eliminado',
      role: stylist?.role ?? 'worker',
      bookings: 0,
      completed: 0,
      cancelled: 0,
      noShows: 0,
      revenueCents: 0,
      bookedMinutes: 0,
      tipsCents: 0,
      estimatedCommissionCents: 0,
      targetCents: stylist?.monthlyTargetCents ?? null,
    };
    teamStats.bookings += 1;
    if (isCompleted) {
      teamStats.completed += 1;
      teamStats.revenueCents += row.priceCentsSnapshot;
      teamStats.tipsCents += row.tipCents;
      teamStats.estimatedCommissionCents += Math.round(
        (row.priceCentsSnapshot * (stylist?.commissionBps ?? 0)) / 10_000,
      );
    }
    if (isCancelled) teamStats.cancelled += 1;
    if (isNoShow) teamStats.noShows += 1;
    if (occupied) teamStats.bookedMinutes += rowMinutes;
    teamPerformance.set(row.stylistId, teamStats);
  }

  const closureSet = new Set(closures.map((closure) => closure.date));
  const salonHoursByDay = new Map(salonHours.map((hours) => [hours.weekday, hours]));
  const staffHoursByStylist = new Map<
    string,
    Map<number, (typeof staffHours)[number]['stylist_hours']>
  >();
  for (const row of staffHours) {
    const map = staffHoursByStylist.get(row.stylist_hours.stylistId) ?? new Map();
    map.set(row.stylist_hours.weekday, row.stylist_hours);
    staffHoursByStylist.set(row.stylist_hours.stylistId, map);
  }
  let capacityMinutes = 0;
  for (const date of datesBetween(from, to)) {
    if (closureSet.has(date)) continue;
    const weekday = localWeekday(date);
    for (const stylist of stylistRows.filter((row) => row.isActive)) {
      const onLeave = leaves.some(
        (leave) => leave.stylistId === stylist.id && leave.startsOn <= date && leave.endsOn >= date,
      );
      if (onLeave) continue;
      const overrides = staffHoursByStylist.get(stylist.id);
      const schedule = overrides ? overrides.get(weekday) : salonHoursByDay.get(weekday);
      if (schedule) capacityMinutes += minutesInSchedule(schedule);
    }
  }

  const clientHistory = new Map<string, typeof allClientRows>();
  for (const row of allClientRows) {
    if (!row.salonClientId || row.status === 'cancelled') continue;
    const history = clientHistory.get(row.salonClientId) ?? [];
    history.push(row);
    clientHistory.set(row.salonClientId, history);
  }
  const periodClientIds = new Set(
    rows
      .filter((row) => row.salonClientId && row.status !== 'cancelled')
      .map((row) => row.salonClientId as string),
  );
  let newClients = 0;
  let returningClients = 0;
  for (const clientId of periodClientIds) {
    const history = clientHistory.get(clientId) ?? [];
    const first = history[0];
    if (first && first.startsAt >= rangeStart) newClients += 1;
    else returningClients += 1;
  }

  const cohortMap = new Map<
    string,
    { cohort: string; clients: Set<string>; repeated: Set<string> }
  >();
  for (const [clientId, history] of clientHistory) {
    const first = history[0];
    if (!first) continue;
    const cohort = monthKey(first.startsAt, salon.timezone);
    const value = cohortMap.get(cohort) ?? { cohort, clients: new Set(), repeated: new Set() };
    value.clients.add(clientId);
    if (history.some((row) => row.id !== first.id)) value.repeated.add(clientId);
    cohortMap.set(cohort, value);
  }

  const attendanceBase = completedCount + noShowCount;
  const uniqueClients = periodClientIds.size;
  return c.json({
    range: { from, to },
    kpis: {
      bookings: rows.length,
      completed: completedCount,
      cancelled: cancelledCount,
      noShows: noShowCount,
      revenueCents,
      collectedCents,
      tipsCents,
      averageTicketCents: completedCount ? Math.round(revenueCents / completedCount) : 0,
      attendanceRate: attendanceBase ? Math.round((completedCount / attendanceBase) * 100) : 0,
      cancellationRate: rows.length ? Math.round((cancelledCount / rows.length) * 100) : 0,
      noShowRate: attendanceBase ? Math.round((noShowCount / attendanceBase) * 100) : 0,
      occupancyRate: capacityMinutes
        ? Math.min(100, Math.round((bookedMinutes / capacityMinutes) * 100))
        : 0,
      bookedMinutes,
      capacityMinutes,
      averageLeadHours: rows.length ? Math.round(leadMinutesTotal / rows.length / 60) : 0,
      uniqueClients,
      newClients,
      returningClients,
      repeatRate: uniqueClients ? Math.round((returningClients / uniqueClients) * 100) : 0,
      recoveredBookings,
      recoveredRevenueCents,
    },
    daily: [...dailyMap.values()],
    services: [...servicePerformance.values()].sort((a, b) => b.revenueCents - a.revenueCents),
    team: [...teamPerformance.values()].sort((a, b) => b.revenueCents - a.revenueCents),
    sources: [...sourceMap].map(([source, count]) => ({ source, count })),
    paymentMethods: [...paymentMethodMap].map(([method, amountCents]) => ({ method, amountCents })),
    waitlist: { recoveredBookings, recoveredRevenueCents },
    promotions: { discountedBookings, estimatedDiscountCents: discountsCents },
    cohorts: [...cohortMap.values()]
      .sort((a, b) => a.cohort.localeCompare(b.cohort))
      .slice(-12)
      .map((cohort) => ({
        cohort: cohort.cohort,
        clients: cohort.clients.size,
        repeated: cohort.repeated.size,
        retentionRate: cohort.clients.size
          ? Math.round((cohort.repeated.size / cohort.clients.size) * 100)
          : 0,
      })),
  });
});

export const adminAnalyticsRoutes = app;
