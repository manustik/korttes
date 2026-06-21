import { zValidator } from '@hono/zod-validator';
import {
  bookings,
  customers,
  getDb,
  openingHours,
  salonBlocks,
  salons,
  services,
  stylists,
} from '@korttes/db';
import {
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
import { and, asc, count, desc, eq, gte, lt } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { pgErrorCode } from '../lib/booking.js';
import { requireAuth, requireSalon, type SalonVariables } from '../middleware/auth.js';

function isUniqueViolation(err: unknown): boolean {
  return pgErrorCode(err) === '23505';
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
      .values({ ...c.req.valid('json'), authUserId: c.get('authUserId') })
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

app.get('/services', async (c) => {
  const db = getDb();
  const rows = await db.query.services.findMany({
    where: eq(services.salonId, c.get('salon').id),
    orderBy: [asc(services.sortOrder), asc(services.createdAt)],
  });
  return c.json({ services: rows });
});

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

app.post('/bookings/:id/cancel', async (c) => {
  const db = getDb();
  const [row] = await db
    .update(bookings)
    .set({ status: 'cancelled' })
    .where(and(eq(bookings.id, c.req.param('id')), eq(bookings.salonId, c.get('salon').id)))
    .returning();
  if (!row) throw new HTTPException(404, { message: 'Booking not found' });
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
      .set({ status: value ? 'no_show' : 'confirmed' })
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
  sanctionMessage: z.string().max(280).nullable(),
});

app.get('/protection', (c) => {
  const s = c.get('salon');
  return c.json({
    maxNoShows: s.maxNoShows,
    maxActiveBookings: s.maxActiveBookings,
    allowSameDay: s.allowSameDay,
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
