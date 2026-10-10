import { zValidator } from '@hono/zod-validator';
import {
  bookings,
  getDb,
  products,
  sales,
  salonClients,
  salons,
  stylists,
  teamLeaveRequests,
  teamTimeEntries,
  workers,
} from '@korttes/db';
import { dateSchema, hasProPlan, localToUtcIso, utcToLocalDateString } from '@korttes/shared';
import { and, asc, count, desc, eq, gte, inArray, isNull, lt } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { pgErrorCode } from '../lib/booking.js';
import { hasImageSignature, logoExtension } from '../lib/images.js';
import { getSupabaseAdmin } from '../lib/supabase.js';
import { resolvedTeamPermissions } from '../lib/team-permissions.js';
import { ensureWorker } from '../lib/worker.js';
import { type AuthVariables, requireAuth } from '../middleware/auth.js';

async function membership(authUserId: string, stylistId: string, pro = false) {
  const db = getDb();
  const worker = await ensureWorker(authUserId);
  const [row] = await db
    .select({ stylist: stylists, salon: salons })
    .from(stylists)
    .innerJoin(salons, eq(salons.id, stylists.salonId))
    .where(and(eq(stylists.id, stylistId), eq(stylists.workerId, worker.id)))
    .limit(1);
  if (!row) throw new HTTPException(404, { message: 'team_membership_not_found' });
  if (!row.stylist.isActive) {
    throw new HTTPException(403, { message: 'team_membership_inactive' });
  }
  if (row.salon.accessSuspended) {
    throw new HTTPException(403, { message: 'salon_suspended' });
  }
  if (pro && !hasProPlan(row.salon)) throw new HTTPException(402, { message: 'pro_required' });
  return { worker, ...row };
}

function addDays(date: string, amount: number): string {
  const value = new Date(`${date}T12:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + amount);
  return value.toISOString().slice(0, 10);
}

/** Worker (barber) account routes — the third role. Any authed user is a worker here. */
export const workerRoutes = new Hono<{ Variables: AuthVariables }>()
  .use('*', requireAuth)
  .get('/me', async (c) => {
    const db = getDb();
    const worker = await ensureWorker(c.get('authUserId'), { name: null });
    const teams = await db
      .select({
        stylist: stylists,
        salonName: salons.name,
        salonSlug: salons.slug,
        subscriptionStatus: salons.subscriptionStatus,
        currentPeriodEnd: salons.currentPeriodEnd,
        accessSuspended: salons.accessSuspended,
      })
      .from(stylists)
      .innerJoin(salons, eq(stylists.salonId, salons.id))
      .where(eq(stylists.workerId, worker.id));
    return c.json({
      worker: { id: worker.id, uid: worker.uid, name: worker.name, photoUrl: worker.photoUrl },
      salons: teams.map((team) => ({
        stylistId: team.stylist.id,
        salonName: team.salonName,
        salonSlug: team.salonSlug,
        isActive: team.stylist.isActive,
        pro: hasProPlan(team),
        role: team.stylist.role,
        resolvedPermissions: resolvedTeamPermissions(team.stylist),
      })),
    });
  })
  .patch(
    '/me',
    zValidator('json', z.object({ name: z.string().max(80).optional() })),
    async (c) => {
      const db = getDb();
      const worker = await ensureWorker(c.get('authUserId'));
      const body = c.req.valid('json');
      const updated = await db.transaction(async (tx) => {
        const [row] = await tx
          .update(workers)
          .set(body)
          .where(eq(workers.id, worker.id))
          .returning();
        if (body.name) {
          await tx
            .update(stylists)
            .set({ name: body.name })
            .where(eq(stylists.workerId, worker.id));
        }
        return row;
      });
      return c.json({ worker: updated });
    },
  )
  .post('/me/photo', async (c) => {
    const worker = await ensureWorker(c.get('authUserId'));
    const body = await c.req.parseBody();
    const file = body.file;
    if (!(file instanceof File)) throw new HTTPException(400, { message: 'no_file' });
    const ext = logoExtension(file.type);
    if (!ext) throw new HTTPException(400, { message: 'bad_type' });
    if (file.size > 2 * 1024 * 1024) throw new HTTPException(400, { message: 'too_large' });
    const buffer = Buffer.from(await file.arrayBuffer());
    if (!hasImageSignature(buffer, file.type)) {
      throw new HTTPException(400, { message: 'bad_image' });
    }
    const path = `workers/${worker.id}/profile-${Date.now()}.${ext}`;
    const storage = getSupabaseAdmin().storage.from('salon-logos');
    const { error } = await storage.upload(path, buffer, {
      contentType: file.type,
      upsert: true,
    });
    if (error) throw new HTTPException(500, { message: 'upload_failed' });
    const photoUrl = storage.getPublicUrl(path).data.publicUrl;
    const [updated] = await getDb()
      .update(workers)
      .set({ photoUrl })
      .where(eq(workers.id, worker.id))
      .returning();
    return c.json({ worker: updated });
  })
  .get('/bookings', async (c) => {
    const db = getDb();
    const worker = await ensureWorker(c.get('authUserId'));
    const myStylists = await db
      .select({ id: stylists.id })
      .from(stylists)
      .innerJoin(salons, eq(salons.id, stylists.salonId))
      .where(
        and(
          eq(stylists.workerId, worker.id),
          eq(stylists.isActive, true),
          eq(salons.accessSuspended, false),
        ),
      );
    const ids = myStylists.map((s) => s.id);
    if (ids.length === 0) return c.json({ bookings: [] });

    const rows = await db
      .select({
        id: bookings.id,
        startsAt: bookings.startsAt,
        endsAt: bookings.endsAt,
        status: bookings.status,
        customerName: bookings.customerName,
        salonName: salons.name,
        salonTimezone: salons.timezone,
        serviceName: bookings.serviceNameSnapshot,
        source: bookings.source,
        confirmationStatus: bookings.confirmationStatus,
      })
      .from(bookings)
      .innerJoin(salons, eq(bookings.salonId, salons.id))
      .where(inArray(bookings.stylistId, ids))
      .orderBy(desc(bookings.startsAt));
    return c.json({ bookings: rows });
  })
  .get('/salons/:stylistId', async (c) => {
    const row = await membership(c.get('authUserId'), c.req.param('stylistId'));
    return c.json({
      stylist: row.stylist,
      salon: {
        id: row.salon.id,
        name: row.salon.name,
        slug: row.salon.slug,
        timezone: row.salon.timezone,
      },
      permissions: resolvedTeamPermissions(row.stylist),
    });
  })
  .get(
    '/salons/:stylistId/management',
    zValidator('query', z.object({ date: dateSchema.optional() })),
    async (c) => {
      const row = await membership(c.get('authUserId'), c.req.param('stylistId'));
      if (!hasProPlan(row.salon)) throw new HTTPException(402, { message: 'pro_required' });
      const permissions = resolvedTeamPermissions(row.stylist);
      if (!Object.values(permissions).some(Boolean)) {
        throw new HTTPException(403, { message: 'team_permission_required' });
      }

      const db = getDb();
      const date =
        c.req.valid('query').date ?? utcToLocalDateString(new Date(), row.salon.timezone);
      const dayStart = new Date(localToUtcIso(date, 0, row.salon.timezone));
      const dayEnd = new Date(localToUtcIso(addDays(date, 1), 0, row.salon.timezone));
      const periodStart = new Date(Date.now() - 30 * 86_400_000);

      const [agendaRows, clientRows, clientTotalRows, periodBookings, productRows, saleRows] =
        await Promise.all([
          permissions.agenda
            ? db
                .select({
                  id: bookings.id,
                  startsAt: bookings.startsAt,
                  endsAt: bookings.endsAt,
                  status: bookings.status,
                  customerName: bookings.customerName,
                  serviceName: bookings.serviceNameSnapshot,
                  stylistName: stylists.name,
                  source: bookings.source,
                })
                .from(bookings)
                .innerJoin(stylists, eq(stylists.id, bookings.stylistId))
                .where(
                  and(
                    eq(bookings.salonId, row.salon.id),
                    gte(bookings.startsAt, dayStart),
                    lt(bookings.startsAt, dayEnd),
                  ),
                )
                .orderBy(asc(bookings.startsAt), asc(stylists.name))
            : Promise.resolve([]),
          permissions.clients
            ? db.query.salonClients.findMany({
                where: eq(salonClients.salonId, row.salon.id),
                orderBy: [desc(salonClients.updatedAt)],
                limit: 50,
                columns: {
                  id: true,
                  name: true,
                  email: true,
                  phone: true,
                  updatedAt: true,
                },
              })
            : Promise.resolve([]),
          permissions.clients
            ? db
                .select({ total: count() })
                .from(salonClients)
                .where(eq(salonClients.salonId, row.salon.id))
            : Promise.resolve([]),
          permissions.stats
            ? db.query.bookings.findMany({
                where: and(eq(bookings.salonId, row.salon.id), gte(bookings.startsAt, periodStart)),
                columns: {
                  status: true,
                  startsAt: true,
                  priceCentsSnapshot: true,
                  tipCents: true,
                },
              })
            : Promise.resolve([]),
          permissions.operations
            ? db.query.products.findMany({
                where: and(eq(products.salonId, row.salon.id), eq(products.isActive, true)),
                columns: {
                  id: true,
                  name: true,
                  stockQuantity: true,
                  lowStockThreshold: true,
                  costCents: true,
                },
              })
            : Promise.resolve([]),
          permissions.operations
            ? db.query.sales.findMany({
                where: and(eq(sales.salonId, row.salon.id), gte(sales.createdAt, periodStart)),
                columns: {
                  status: true,
                  totalCents: true,
                  refundedCents: true,
                },
              })
            : Promise.resolve([]),
        ]);

      const completed = periodBookings.filter(
        (booking) =>
          booking.status === 'completed' ||
          (booking.status === 'confirmed' && booking.startsAt < new Date()),
      );
      const activeSales = saleRows.filter((sale) =>
        ['paid', 'partial', 'refunded'].includes(sale.status),
      );

      return c.json({
        date,
        salon: { name: row.salon.name, timezone: row.salon.timezone },
        permissions,
        agenda: permissions.agenda ? agendaRows : null,
        clients: permissions.clients
          ? { total: clientTotalRows[0]?.total ?? 0, recent: clientRows }
          : null,
        stats: permissions.stats
          ? {
              bookings: periodBookings.length,
              completed: completed.length,
              cancelled: periodBookings.filter((booking) => booking.status === 'cancelled').length,
              noShows: periodBookings.filter((booking) => booking.status === 'no_show').length,
              revenueCents: completed.reduce((sum, booking) => sum + booking.priceCentsSnapshot, 0),
              tipsCents: completed.reduce((sum, booking) => sum + booking.tipCents, 0),
            }
          : null,
        operations: permissions.operations
          ? {
              activeProducts: productRows.length,
              lowStockProducts: productRows.filter(
                (product) => product.stockQuantity <= product.lowStockThreshold,
              ).length,
              inventoryCostCents: productRows.reduce(
                (sum, product) => sum + product.stockQuantity * product.costCents,
                0,
              ),
              salesCents: activeSales.reduce(
                (sum, sale) => sum + sale.totalCents - sale.refundedCents,
                0,
              ),
            }
          : null,
      });
    },
  )
  .get(
    '/salons/:stylistId/stats',
    zValidator('query', z.object({ from: dateSchema.optional(), to: dateSchema.optional() })),
    async (c) => {
      const row = await membership(c.get('authUserId'), c.req.param('stylistId'), true);
      const query = c.req.valid('query');
      const today = utcToLocalDateString(new Date(), row.salon.timezone);
      const to = query.to ?? today;
      const from = query.from ?? addDays(to, -29);
      const rangeStart = new Date(localToUtcIso(from, 0, row.salon.timezone));
      const rangeEnd = new Date(localToUtcIso(addDays(to, 1), 0, row.salon.timezone));
      const rows = await getDb().query.bookings.findMany({
        where: and(
          eq(bookings.stylistId, row.stylist.id),
          gte(bookings.startsAt, rangeStart),
          lt(bookings.startsAt, rangeEnd),
        ),
      });
      let completed = 0;
      let revenueCents = 0;
      let tipsCents = 0;
      let noShows = 0;
      let cancelled = 0;
      for (const booking of rows) {
        if (
          booking.status === 'completed' ||
          (booking.status === 'confirmed' && booking.startsAt < new Date())
        ) {
          completed += 1;
          revenueCents += booking.priceCentsSnapshot;
          tipsCents += booking.tipCents;
        }
        if (booking.status === 'no_show') noShows += 1;
        if (booking.status === 'cancelled') cancelled += 1;
      }
      return c.json({
        range: { from, to },
        stats: {
          bookings: rows.length,
          completed,
          noShows,
          cancelled,
          revenueCents,
          tipsCents,
          estimatedCommissionCents: Math.round((revenueCents * row.stylist.commissionBps) / 10_000),
          targetCents: row.stylist.monthlyTargetCents,
        },
      });
    },
  )
  .get('/leave', async (c) => {
    const worker = await ensureWorker(c.get('authUserId'));
    const memberships = await getDb()
      .select({ id: stylists.id })
      .from(stylists)
      .where(eq(stylists.workerId, worker.id));
    const ids = memberships.map((row) => row.id);
    if (ids.length === 0) return c.json({ leave: [] });
    const rows = await getDb().query.teamLeaveRequests.findMany({
      where: inArray(teamLeaveRequests.stylistId, ids),
      orderBy: [desc(teamLeaveRequests.createdAt)],
    });
    return c.json({ leave: rows });
  })
  .post(
    '/leave',
    zValidator(
      'json',
      z
        .object({
          stylistId: z.string().uuid(),
          startsOn: dateSchema,
          endsOn: dateSchema,
          reason: z.string().trim().max(500).nullable().optional(),
        })
        .refine((value) => value.endsOn >= value.startsOn, {
          path: ['endsOn'],
          message: 'endsOn must be on or after startsOn',
        }),
    ),
    async (c) => {
      const row = await membership(c.get('authUserId'), c.req.valid('json').stylistId, true);
      const body = c.req.valid('json');
      const [leave] = await getDb()
        .insert(teamLeaveRequests)
        .values({
          salonId: row.salon.id,
          stylistId: row.stylist.id,
          startsOn: body.startsOn,
          endsOn: body.endsOn,
          reason: body.reason,
        })
        .returning();
      return c.json({ leave }, 201);
    },
  )
  .delete('/leave/:id', async (c) => {
    const db = getDb();
    const worker = await ensureWorker(c.get('authUserId'));
    const [leave] = await db
      .select({ leave: teamLeaveRequests })
      .from(teamLeaveRequests)
      .innerJoin(stylists, eq(stylists.id, teamLeaveRequests.stylistId))
      .where(and(eq(teamLeaveRequests.id, c.req.param('id')), eq(stylists.workerId, worker.id)))
      .limit(1);
    if (!leave) throw new HTTPException(404, { message: 'Leave request not found' });
    const [updated] = await db
      .update(teamLeaveRequests)
      .set({ status: 'cancelled', updatedAt: new Date() })
      .where(eq(teamLeaveRequests.id, leave.leave.id))
      .returning();
    return c.json({ leave: updated });
  })
  .get('/time-entries', async (c) => {
    const worker = await ensureWorker(c.get('authUserId'));
    const memberships = await getDb()
      .select({ id: stylists.id })
      .from(stylists)
      .where(eq(stylists.workerId, worker.id));
    const ids = memberships.map((row) => row.id);
    if (ids.length === 0) return c.json({ entries: [] });
    const entries = await getDb().query.teamTimeEntries.findMany({
      where: inArray(teamTimeEntries.stylistId, ids),
      orderBy: [desc(teamTimeEntries.clockedInAt)],
      limit: 200,
    });
    return c.json({ entries });
  })
  .post(
    '/clock-in',
    zValidator(
      'json',
      z.object({
        stylistId: z.string().uuid(),
        note: z.string().trim().max(500).nullable().optional(),
      }),
    ),
    async (c) => {
      const row = await membership(c.get('authUserId'), c.req.valid('json').stylistId, true);
      const db = getDb();
      const open = await db.query.teamTimeEntries.findFirst({
        where: and(
          eq(teamTimeEntries.stylistId, row.stylist.id),
          isNull(teamTimeEntries.clockedOutAt),
        ),
      });
      if (open) throw new HTTPException(409, { message: 'clock_already_open' });
      try {
        const [entry] = await db
          .insert(teamTimeEntries)
          .values({
            salonId: row.salon.id,
            stylistId: row.stylist.id,
            note: c.req.valid('json').note,
          })
          .returning();
        return c.json({ entry }, 201);
      } catch (error) {
        if (pgErrorCode(error) === '23505') {
          throw new HTTPException(409, { message: 'clock_already_open' });
        }
        throw error;
      }
    },
  )
  .post('/clock-out', zValidator('json', z.object({ stylistId: z.string().uuid() })), async (c) => {
    const row = await membership(c.get('authUserId'), c.req.valid('json').stylistId, true);
    const db = getDb();
    const open = await db.query.teamTimeEntries.findFirst({
      where: and(
        eq(teamTimeEntries.stylistId, row.stylist.id),
        isNull(teamTimeEntries.clockedOutAt),
      ),
      orderBy: [desc(teamTimeEntries.clockedInAt)],
    });
    if (!open) throw new HTTPException(409, { message: 'clock_not_open' });
    const [entry] = await db
      .update(teamTimeEntries)
      .set({ clockedOutAt: new Date() })
      .where(and(eq(teamTimeEntries.id, open.id), isNull(teamTimeEntries.clockedOutAt)))
      .returning();
    if (!entry) throw new HTTPException(409, { message: 'clock_not_open' });
    return c.json({ entry });
  })
  .post('/join', zValidator('json', z.object({ code: z.string().min(1) })), async (c) => {
    const db = getDb();
    const worker = await ensureWorker(c.get('authUserId'));
    const salon = await db.query.salons.findFirst({
      where: eq(salons.workerInviteCode, c.req.valid('json').code),
    });
    if (!salon) throw new HTTPException(404, { message: 'invite_not_found' });
    if (!hasProPlan(salon)) throw new HTTPException(402, { message: 'pro_required' });

    const already = await db.query.stylists.findFirst({
      where: and(eq(stylists.salonId, salon.id), eq(stylists.workerId, worker.id)),
    });
    if (already && !already.isActive) {
      await db
        .update(stylists)
        .set({ isActive: true, name: worker.name ?? already.name })
        .where(and(eq(stylists.id, already.id), eq(stylists.salonId, salon.id)));
    } else if (!already) {
      try {
        await db
          .insert(stylists)
          .values({ salonId: salon.id, name: worker.name ?? 'Barber', workerId: worker.id });
      } catch (error) {
        if (pgErrorCode(error) !== '23505') throw error;
      }
    }
    return c.json({ ok: true, salonName: salon.name });
  });
