import { zValidator } from '@hono/zod-validator';
import { getDb, stylists, teamLeaveRequests, teamTimeEntries, workers } from '@korttes/db';
import { dateSchema } from '@korttes/shared';
import { and, asc, desc, eq, gte, isNull, lte } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { pgErrorCode } from '../lib/booking.js';
import { resolvedTeamPermissions } from '../lib/team-permissions.js';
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

const teamSettingsSchema = z.object({
  role: z.enum(['worker', 'manager', 'receptionist']).optional(),
  permissions: z
    .object({
      agenda: z.boolean().optional(),
      clients: z.boolean().optional(),
      stats: z.boolean().optional(),
      operations: z.boolean().optional(),
    })
    .optional(),
  commissionBps: z.number().int().min(0).max(10_000).optional(),
  productCommissionBps: z.number().int().min(0).max(10_000).optional(),
  monthlyTargetCents: z.number().int().min(0).max(100_000_000).nullable().optional(),
  allowWalkIns: z.boolean().optional(),
  employmentStartedAt: dateSchema.nullable().optional(),
});

app.get('/team', async (c) => {
  const rows = await getDb()
    .select({
      stylist: stylists,
      workerUid: workers.uid,
      workerName: workers.name,
      workerPhotoUrl: workers.photoUrl,
    })
    .from(stylists)
    .leftJoin(workers, eq(workers.id, stylists.workerId))
    .where(eq(stylists.salonId, c.get('salon').id))
    .orderBy(asc(stylists.sortOrder), asc(stylists.createdAt));
  return c.json({
    assignmentStrategy: c.get('salon').assignmentStrategy,
    team: rows.map((row) => ({
      ...row.stylist,
      worker: row.workerUid
        ? { uid: row.workerUid, name: row.workerName, photoUrl: row.workerPhotoUrl }
        : null,
      resolvedPermissions: resolvedTeamPermissions(row.stylist),
    })),
  });
});

app.patch('/team/:id', zValidator('json', teamSettingsSchema), async (c) => {
  const db = getDb();
  const [stylist] = await db
    .update(stylists)
    .set(c.req.valid('json'))
    .where(and(eq(stylists.id, c.req.param('id')), eq(stylists.salonId, c.get('salon').id)))
    .returning();
  if (!stylist) throw new HTTPException(404, { message: 'Stylist not found' });
  return c.json({ stylist, resolvedPermissions: resolvedTeamPermissions(stylist) });
});

app.get(
  '/team/leave',
  zValidator(
    'query',
    z.object({
      status: z.enum(['pending', 'approved', 'rejected', 'cancelled']).optional(),
      from: dateSchema.optional(),
      to: dateSchema.optional(),
    }),
  ),
  async (c) => {
    const query = c.req.valid('query');
    const rows = await getDb()
      .select({
        id: teamLeaveRequests.id,
        stylistId: teamLeaveRequests.stylistId,
        stylistName: stylists.name,
        startsOn: teamLeaveRequests.startsOn,
        endsOn: teamLeaveRequests.endsOn,
        reason: teamLeaveRequests.reason,
        status: teamLeaveRequests.status,
        reviewedAt: teamLeaveRequests.reviewedAt,
        createdAt: teamLeaveRequests.createdAt,
      })
      .from(teamLeaveRequests)
      .innerJoin(stylists, eq(stylists.id, teamLeaveRequests.stylistId))
      .where(
        and(
          eq(teamLeaveRequests.salonId, c.get('salon').id),
          query.status ? eq(teamLeaveRequests.status, query.status) : undefined,
          query.from ? gte(teamLeaveRequests.endsOn, query.from) : undefined,
          query.to ? lte(teamLeaveRequests.startsOn, query.to) : undefined,
        ),
      )
      .orderBy(desc(teamLeaveRequests.startsOn), desc(teamLeaveRequests.createdAt));
    return c.json({ leave: rows });
  },
);

app.post(
  '/team/leave',
  zValidator(
    'json',
    z
      .object({
        stylistId: z.string().uuid(),
        startsOn: dateSchema,
        endsOn: dateSchema,
        reason: z.string().trim().max(500).nullable().optional(),
        status: z.enum(['pending', 'approved']).default('approved'),
      })
      .refine((value) => value.endsOn >= value.startsOn, {
        path: ['endsOn'],
        message: 'endsOn must be on or after startsOn',
      }),
  ),
  async (c) => {
    const db = getDb();
    const body = c.req.valid('json');
    const stylist = await db.query.stylists.findFirst({
      where: and(eq(stylists.id, body.stylistId), eq(stylists.salonId, c.get('salon').id)),
    });
    if (!stylist) throw new HTTPException(404, { message: 'Stylist not found' });
    const [leave] = await db
      .insert(teamLeaveRequests)
      .values({
        salonId: c.get('salon').id,
        stylistId: stylist.id,
        startsOn: body.startsOn,
        endsOn: body.endsOn,
        reason: body.reason,
        status: body.status,
        reviewedAt: body.status === 'approved' ? new Date() : null,
      })
      .returning();
    return c.json({ leave }, 201);
  },
);

app.patch(
  '/team/leave/:id',
  zValidator('json', z.object({ status: z.enum(['approved', 'rejected', 'cancelled']) })),
  async (c) => {
    const db = getDb();
    const [leave] = await db
      .update(teamLeaveRequests)
      .set({
        status: c.req.valid('json').status,
        reviewedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(teamLeaveRequests.id, c.req.param('id')),
          eq(teamLeaveRequests.salonId, c.get('salon').id),
        ),
      )
      .returning();
    if (!leave) throw new HTTPException(404, { message: 'Leave request not found' });
    return c.json({ leave });
  },
);

app.get(
  '/team/time-entries',
  zValidator(
    'query',
    z.object({
      stylistId: z.string().uuid().optional(),
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
    }),
  ),
  async (c) => {
    const query = c.req.valid('query');
    const rows = await getDb()
      .select({
        id: teamTimeEntries.id,
        stylistId: teamTimeEntries.stylistId,
        stylistName: stylists.name,
        clockedInAt: teamTimeEntries.clockedInAt,
        clockedOutAt: teamTimeEntries.clockedOutAt,
        note: teamTimeEntries.note,
      })
      .from(teamTimeEntries)
      .innerJoin(stylists, eq(stylists.id, teamTimeEntries.stylistId))
      .where(
        and(
          eq(teamTimeEntries.salonId, c.get('salon').id),
          query.stylistId ? eq(teamTimeEntries.stylistId, query.stylistId) : undefined,
          query.from ? gte(teamTimeEntries.clockedInAt, query.from) : undefined,
          query.to ? lte(teamTimeEntries.clockedInAt, query.to) : undefined,
        ),
      )
      .orderBy(desc(teamTimeEntries.clockedInAt));
    return c.json({ entries: rows });
  },
);

app.post(
  '/team/time-entries',
  zValidator(
    'json',
    z
      .object({
        stylistId: z.string().uuid(),
        clockedInAt: z.coerce.date(),
        clockedOutAt: z.coerce.date().nullable().optional(),
        note: z.string().trim().max(500).nullable().optional(),
      })
      .refine((value) => !value.clockedOutAt || value.clockedOutAt > value.clockedInAt, {
        path: ['clockedOutAt'],
        message: 'clockedOutAt must be after clockedInAt',
      }),
  ),
  async (c) => {
    const db = getDb();
    const body = c.req.valid('json');
    const stylist = await db.query.stylists.findFirst({
      where: and(eq(stylists.id, body.stylistId), eq(stylists.salonId, c.get('salon').id)),
    });
    if (!stylist) throw new HTTPException(404, { message: 'Stylist not found' });
    if (!body.clockedOutAt) {
      const open = await db.query.teamTimeEntries.findFirst({
        where: and(eq(teamTimeEntries.stylistId, stylist.id), isNull(teamTimeEntries.clockedOutAt)),
      });
      if (open) throw new HTTPException(409, { message: 'clock_already_open' });
    }
    try {
      const [entry] = await db
        .insert(teamTimeEntries)
        .values({ salonId: c.get('salon').id, ...body })
        .returning();
      return c.json({ entry }, 201);
    } catch (error) {
      if (pgErrorCode(error) === '23505') {
        throw new HTTPException(409, { message: 'clock_already_open' });
      }
      throw error;
    }
  },
);

export const adminTeamRoutes = app;
