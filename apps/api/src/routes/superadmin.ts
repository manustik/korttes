import { zValidator } from '@hono/zod-validator';
import {
  bookings,
  discountCodes,
  getDb,
  payments,
  salons,
  services,
  smsMessages,
  stylists,
} from '@korttes/db';
import { discountCodeSchema } from '@korttes/shared';
import { env } from '@korttes/shared/env';
import {
  type AnyColumn,
  and,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  or,
  sql,
  sum,
} from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { type AuthVariables, requireAuth, requireSuperadmin } from '../middleware/auth.js';

const PRICE = env.SUBSCRIPTION_PRICE_CENTS;
const SMS_COST = env.SMS_COST_CENTS_PER_SEGMENT;

const app = new Hono<{ Variables: AuthVariables }>();
app.use('*', requireAuth);
app.use('*', requireSuperadmin);

function daysAgo(n: number): Date {
  return new Date(Date.now() - n * 24 * 60 * 60 * 1000);
}
function monthStart(): Date {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}
const num = (v: unknown): number => Number(v ?? 0);

app.get('/me', (c) => c.json({ isSuperadmin: true, email: c.get('authEmail') }));

// ── Overview KPIs ────────────────────────────────────────────────────────────
app.get('/overview', async (c) => {
  const db = getDb();
  const since30 = daysAgo(30);

  const [byStatus, salonTotal, newThisMonth, book30, pay30, smsAgg] = await Promise.all([
    db
      .select({ status: salons.subscriptionStatus, n: count() })
      .from(salons)
      .groupBy(salons.subscriptionStatus),
    db.select({ n: count() }).from(salons),
    db.select({ n: count() }).from(salons).where(gte(salons.createdAt, monthStart())),
    db
      .select({
        total: count(),
        cancelled: sql<number>`count(*) filter (where ${bookings.status} = 'cancelled')`,
      })
      .from(bookings)
      .where(gte(bookings.createdAt, since30)),
    db
      .select({ paid: sum(payments.amountCents) })
      .from(payments)
      .where(and(eq(payments.status, 'paid'), gte(payments.createdAt, since30))),
    db
      .select({ status: smsMessages.status, n: count(), segs: sum(smsMessages.segments) })
      .from(smsMessages)
      .where(gte(smsMessages.createdAt, since30))
      .groupBy(smsMessages.status),
  ]);

  const statusMap = { none: 0, active: 0, past_due: 0, canceled: 0 };
  for (const r of byStatus) statusMap[r.status] = num(r.n);
  const sentSegments = num(smsAgg.find((s) => s.status === 'sent')?.segs);

  return c.json({
    salons: {
      total: num(salonTotal[0]?.n),
      byStatus: statusMap,
      newThisMonth: num(newThisMonth[0]?.n),
    },
    activeSubscriptions: statusMap.active,
    mrrCents: statusMap.active * PRICE,
    bookings: { last30d: num(book30[0]?.total), cancelledLast30d: num(book30[0]?.cancelled) },
    revenue: { paidLast30dCents: num(pay30[0]?.paid) },
    sms: {
      last30dSent: num(smsAgg.find((s) => s.status === 'sent')?.n),
      last30dFailed: num(smsAgg.find((s) => s.status === 'failed')?.n),
      last30dCostCents: num(sentSegments) * SMS_COST,
    },
    churnRate:
      statusMap.canceled + statusMap.active > 0
        ? statusMap.canceled / (statusMap.canceled + statusMap.active)
        : 0,
  });
});

// ── Salon list ───────────────────────────────────────────────────────────────
const listQuery = z.object({
  q: z.string().optional(),
  status: z.enum(['none', 'active', 'past_due', 'canceled']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

app.get('/salons', zValidator('query', listQuery), async (c) => {
  const db = getDb();
  const { q, status, page, pageSize } = c.req.valid('query');
  const where = and(
    q ? or(ilike(salons.name, `%${q}%`), ilike(salons.slug, `%${q}%`)) : undefined,
    status ? eq(salons.subscriptionStatus, status) : undefined,
  );

  const [totalRows, rows] = await Promise.all([
    db.select({ total: count() }).from(salons).where(where),
    db
      .select({
        id: salons.id,
        name: salons.name,
        slug: salons.slug,
        subscriptionStatus: salons.subscriptionStatus,
        currentPeriodEnd: salons.currentPeriodEnd,
        createdAt: salons.createdAt,
      })
      .from(salons)
      .where(where)
      .orderBy(desc(salons.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
  ]);
  const total = num(totalRows[0]?.total);

  const ids = rows.map((r) => r.id);
  const [bookingCounts, smsCounts] = await Promise.all([
    ids.length
      ? db
          .select({ salonId: bookings.salonId, n: count() })
          .from(bookings)
          .where(inArray(bookings.salonId, ids))
          .groupBy(bookings.salonId)
      : Promise.resolve([]),
    ids.length
      ? db
          .select({ salonId: smsMessages.salonId, n: count() })
          .from(smsMessages)
          .where(inArray(smsMessages.salonId, ids))
          .groupBy(smsMessages.salonId)
      : Promise.resolve([]),
  ]);
  const bMap = new Map(bookingCounts.map((r) => [r.salonId, num(r.n)]));
  const sMap = new Map(smsCounts.map((r) => [r.salonId, num(r.n)]));

  return c.json({
    total,
    page,
    pageSize,
    salons: rows.map((r) => ({
      ...r,
      bookingsCount: bMap.get(r.id) ?? 0,
      smsCount: sMap.get(r.id) ?? 0,
    })),
  });
});

// ── Salon detail ─────────────────────────────────────────────────────────────
app.get('/salons/:id', async (c) => {
  const db = getDb();
  const id = c.req.param('id');
  const salon = await db.query.salons.findFirst({ where: eq(salons.id, id) });
  if (!salon) throw new HTTPException(404, { message: 'Salon not found' });
  const since30 = daysAgo(30);

  const [stylistN, serviceN, bookAll, book30, recentPayments, smsAll, sms30] = await Promise.all([
    db.select({ n: count() }).from(stylists).where(eq(stylists.salonId, id)),
    db.select({ n: count() }).from(services).where(eq(services.salonId, id)),
    db
      .select({
        total: count(),
        cancelled: sql<number>`count(*) filter (where ${bookings.status} = 'cancelled')`,
      })
      .from(bookings)
      .where(eq(bookings.salonId, id)),
    db
      .select({ n: count() })
      .from(bookings)
      .where(and(eq(bookings.salonId, id), gte(bookings.createdAt, since30))),
    db
      .select({
        id: payments.id,
        order: payments.order,
        amountCents: payments.amountCents,
        status: payments.status,
        kind: payments.kind,
        createdAt: payments.createdAt,
        paidAt: payments.paidAt,
      })
      .from(payments)
      .where(eq(payments.salonId, id))
      .orderBy(desc(payments.createdAt))
      .limit(20),
    db
      .select({
        total: count(),
        sent: sql<number>`count(*) filter (where ${smsMessages.status} = 'sent')`,
        failed: sql<number>`count(*) filter (where ${smsMessages.status} = 'failed')`,
        segs: sum(smsMessages.segments),
      })
      .from(smsMessages)
      .where(eq(smsMessages.salonId, id)),
    db
      .select({ n: count() })
      .from(smsMessages)
      .where(and(eq(smsMessages.salonId, id), gte(smsMessages.createdAt, since30))),
  ]);

  return c.json({
    salon,
    counts: {
      stylists: num(stylistN[0]?.n),
      services: num(serviceN[0]?.n),
      bookingsTotal: num(bookAll[0]?.total),
      bookingsCancelled: num(bookAll[0]?.cancelled),
      bookingsLast30d: num(book30[0]?.n),
    },
    payments: recentPayments,
    sms: {
      total: num(smsAll[0]?.total),
      sent: num(smsAll[0]?.sent),
      failed: num(smsAll[0]?.failed),
      last30d: num(sms30[0]?.n),
      estCostCents: num(smsAll[0]?.segs) * SMS_COST,
    },
  });
});

// ── Timeseries ───────────────────────────────────────────────────────────────
const RANGE_DAYS = { '7d': 7, '30d': 30, '90d': 90 } as const;

app.get(
  '/metrics/timeseries',
  zValidator('query', z.object({ range: z.enum(['7d', '30d', '90d']).default('30d') })),
  async (c) => {
    const db = getDb();
    const { range } = c.req.valid('query');
    const days = RANGE_DAYS[range];
    const from = daysAgo(days - 1);
    const day = (col: AnyColumn) => sql<string>`to_char(date_trunc('day', ${col}), 'YYYY-MM-DD')`;

    const [bookRows, salonRows, payRows, smsRows] = await Promise.all([
      db
        .select({ d: day(bookings.createdAt), n: count() })
        .from(bookings)
        .where(gte(bookings.createdAt, from))
        .groupBy(day(bookings.createdAt)),
      db
        .select({ d: day(salons.createdAt), n: count() })
        .from(salons)
        .where(gte(salons.createdAt, from))
        .groupBy(day(salons.createdAt)),
      db
        .select({ d: day(payments.paidAt), v: sum(payments.amountCents) })
        .from(payments)
        .where(and(eq(payments.status, 'paid'), gte(payments.paidAt, from)))
        .groupBy(day(payments.paidAt)),
      db
        .select({ d: day(smsMessages.createdAt), n: count() })
        .from(smsMessages)
        .where(gte(smsMessages.createdAt, from))
        .groupBy(day(smsMessages.createdAt)),
    ]);

    const toMap = (rows: { d: string; n?: unknown; v?: unknown }[], key: 'n' | 'v') =>
      new Map(rows.map((r) => [r.d, num(r[key])]));
    const bM = toMap(bookRows, 'n');
    const sM = toMap(salonRows, 'n');
    const pM = toMap(payRows, 'v');
    const smM = toMap(smsRows, 'n');

    const buckets: {
      date: string;
      bookings: number;
      newSalons: number;
      revenueCents: number;
      sms: number;
    }[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const date = daysAgo(i).toISOString().slice(0, 10);
      buckets.push({
        date,
        bookings: bM.get(date) ?? 0,
        newSalons: sM.get(date) ?? 0,
        revenueCents: pM.get(date) ?? 0,
        sms: smM.get(date) ?? 0,
      });
    }
    return c.json({ range, buckets });
  },
);

// ── Payments (cross-tenant) ──────────────────────────────────────────────────
app.get(
  '/payments',
  zValidator(
    'query',
    z.object({
      page: z.coerce.number().int().min(1).default(1),
      pageSize: z.coerce.number().int().min(1).max(100).default(30),
    }),
  ),
  async (c) => {
    const db = getDb();
    const { page, pageSize } = c.req.valid('query');
    const [totalRows, rows] = await Promise.all([
      db.select({ total: count() }).from(payments),
      db
        .select({
          id: payments.id,
          salonId: payments.salonId,
          salonName: salons.name,
          order: payments.order,
          amountCents: payments.amountCents,
          currency: payments.currency,
          status: payments.status,
          kind: payments.kind,
          createdAt: payments.createdAt,
          paidAt: payments.paidAt,
        })
        .from(payments)
        .innerJoin(salons, eq(payments.salonId, salons.id))
        .orderBy(desc(payments.createdAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
    ]);
    return c.json({ total: num(totalRows[0]?.total), page, pageSize, payments: rows });
  },
);

// ── SMS (cross-tenant + per-salon aggregate) ─────────────────────────────────
app.get('/sms', async (c) => {
  const db = getDb();
  const [recent, perSalon] = await Promise.all([
    db
      .select({
        id: smsMessages.id,
        salonId: smsMessages.salonId,
        salonName: salons.name,
        to: smsMessages.to,
        kind: smsMessages.kind,
        status: smsMessages.status,
        segments: smsMessages.segments,
        createdAt: smsMessages.createdAt,
      })
      .from(smsMessages)
      .innerJoin(salons, eq(smsMessages.salonId, salons.id))
      .orderBy(desc(smsMessages.createdAt))
      .limit(50),
    db
      .select({
        salonId: smsMessages.salonId,
        salonName: salons.name,
        sent: sql<number>`count(*) filter (where ${smsMessages.status} = 'sent')`,
        failed: sql<number>`count(*) filter (where ${smsMessages.status} = 'failed')`,
        disabled: sql<number>`count(*) filter (where ${smsMessages.status} = 'disabled')`,
        totalSegments: sum(smsMessages.segments),
      })
      .from(smsMessages)
      .innerJoin(salons, eq(smsMessages.salonId, salons.id))
      .groupBy(smsMessages.salonId, salons.name),
  ]);
  return c.json({
    recent,
    perSalon: perSalon.map((r) => ({
      ...r,
      sent: num(r.sent),
      failed: num(r.failed),
      disabled: num(r.disabled),
      totalSegments: num(r.totalSegments),
      estCostCents: num(r.totalSegments) * SMS_COST,
    })),
  });
});

// ── Control: subscription comp / suspend ─────────────────────────────────────
app.post(
  '/salons/:id/subscription',
  zValidator(
    'json',
    z.object({
      status: z.enum(['none', 'active', 'past_due', 'canceled']),
      periodEndDays: z.number().int().min(1).max(3650).optional(),
    }),
  ),
  async (c) => {
    const db = getDb();
    const id = c.req.param('id');
    const { status, periodEndDays } = c.req.valid('json');
    const set: Record<string, unknown> = { subscriptionStatus: status };
    if (status === 'active') {
      const d = new Date();
      d.setUTCDate(d.getUTCDate() + (periodEndDays ?? 30));
      set.currentPeriodEnd = d;
      set.canceledAt = null;
    } else if (status === 'canceled') {
      set.canceledAt = new Date();
    }
    const [updated] = await db.update(salons).set(set).where(eq(salons.id, id)).returning({
      id: salons.id,
      subscriptionStatus: salons.subscriptionStatus,
      currentPeriodEnd: salons.currentPeriodEnd,
      canceledAt: salons.canceledAt,
    });
    if (!updated) throw new HTTPException(404, { message: 'Salon not found' });
    return c.json({ salon: updated });
  },
);

// ── Discount codes ───────────────────────────────────────────────────────────
app.get('/discount-codes', async (c) => {
  const db = getDb();
  const rows = await db.select().from(discountCodes).orderBy(desc(discountCodes.createdAt));
  return c.json({ codes: rows });
});

app.post('/discount-codes', zValidator('json', discountCodeSchema), async (c) => {
  const db = getDb();
  const input = c.req.valid('json');
  try {
    const [created] = await db
      .insert(discountCodes)
      .values({
        code: input.code,
        kind: input.kind,
        value: input.value,
        durationMonths: input.durationMonths ?? null,
        maxRedemptions: input.maxRedemptions ?? null,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
      })
      .returning();
    return c.json({ code: created }, 201);
  } catch (err) {
    if (
      typeof err === 'object' &&
      err !== null &&
      (err as { cause?: { code?: string } }).cause?.code === '23505'
    ) {
      throw new HTTPException(409, { message: 'code_taken' });
    }
    throw err;
  }
});

app.patch(
  '/discount-codes/:id',
  zValidator('json', z.object({ isActive: z.boolean() })),
  async (c) => {
    const db = getDb();
    const [updated] = await db
      .update(discountCodes)
      .set({ isActive: c.req.valid('json').isActive })
      .where(eq(discountCodes.id, c.req.param('id')))
      .returning();
    if (!updated) throw new HTTPException(404, { message: 'Code not found' });
    return c.json({ code: updated });
  },
);

/**
 * Deletes a discount code. Salons that applied it keep referential integrity
 * via the `set null` FK, so their next recurring charge reverts to full price.
 * Financial history lives in `payments` and is unaffected.
 */
app.delete('/discount-codes/:id', async (c) => {
  const db = getDb();
  const [deleted] = await db
    .delete(discountCodes)
    .where(eq(discountCodes.id, c.req.param('id')))
    .returning({ id: discountCodes.id });
  if (!deleted) throw new HTTPException(404, { message: 'Code not found' });
  return c.json({ deleted: true });
});

export const superadminRoutes = app;
