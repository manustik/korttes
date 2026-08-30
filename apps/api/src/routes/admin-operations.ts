import { randomBytes } from 'node:crypto';
import { zValidator } from '@hono/zod-validator';
import {
  bookings,
  cashMovements,
  cashSessions,
  getDb,
  inventoryMovements,
  products,
  saleItems,
  sales,
  salonClients,
  serviceProductUsage,
  services,
  stylists,
} from '@korttes/db';
import { and, asc, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { pgErrorCode } from '../lib/booking.js';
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

const productSchema = z.object({
  name: z.string().trim().min(1).max(120),
  sku: z.string().trim().min(1).max(80).nullable().optional(),
  priceCents: z.number().int().min(0).max(10_000_000),
  costCents: z.number().int().min(0).max(10_000_000),
  stockQuantity: z.number().int().min(0).max(10_000_000).optional(),
  lowStockThreshold: z.number().int().min(0).max(10_000_000),
  isActive: z.boolean().optional(),
});

const paymentMethodSchema = z.enum(['cash', 'card', 'transfer', 'bizum', 'other']);

function saleNumber(slug: string): string {
  const date = new Date().toISOString().slice(0, 10).replaceAll('-', '');
  return `${slug.toUpperCase()}-${date}-${randomBytes(3).toString('hex').toUpperCase()}`;
}

app.get('/operations/products', async (c) => {
  const db = getDb();
  const salonId = c.get('salon').id;
  const [productRows, usageRows] = await Promise.all([
    db.query.products.findMany({
      where: eq(products.salonId, salonId),
      orderBy: [asc(products.name)],
    }),
    db
      .select({
        serviceId: serviceProductUsage.serviceId,
        productId: serviceProductUsage.productId,
        quantity: serviceProductUsage.quantity,
      })
      .from(serviceProductUsage)
      .innerJoin(services, eq(services.id, serviceProductUsage.serviceId))
      .where(eq(services.salonId, salonId)),
  ]);
  return c.json({ products: productRows, serviceUsage: usageRows });
});

app.post('/operations/products', zValidator('json', productSchema), async (c) => {
  const [product] = await getDb()
    .insert(products)
    .values({ salonId: c.get('salon').id, ...c.req.valid('json') })
    .returning();
  return c.json({ product }, 201);
});

app.patch(
  '/operations/products/:id',
  zValidator('json', productSchema.omit({ stockQuantity: true }).partial()),
  async (c) => {
    const [product] = await getDb()
      .update(products)
      .set({ ...c.req.valid('json'), updatedAt: new Date() })
      .where(and(eq(products.id, c.req.param('id')), eq(products.salonId, c.get('salon').id)))
      .returning();
    if (!product) throw new HTTPException(404, { message: 'Product not found' });
    return c.json({ product });
  },
);

app.delete('/operations/products/:id', async (c) => {
  const [product] = await getDb()
    .update(products)
    .set({ isActive: false, updatedAt: new Date() })
    .where(and(eq(products.id, c.req.param('id')), eq(products.salonId, c.get('salon').id)))
    .returning();
  if (!product) throw new HTTPException(404, { message: 'Product not found' });
  return c.json({ product });
});

app.post(
  '/operations/products/:id/movements',
  zValidator(
    'json',
    z.object({
      kind: z.enum(['purchase', 'adjustment', 'return']),
      quantityDelta: z
        .number()
        .int()
        .min(-10_000_000)
        .max(10_000_000)
        .refine((value) => value !== 0),
      note: z.string().trim().max(500).nullable().optional(),
    }),
  ),
  async (c) => {
    const db = getDb();
    const body = c.req.valid('json');
    const result = await db.transaction(async (tx) => {
      const product = await tx.query.products.findFirst({
        where: and(eq(products.id, c.req.param('id')), eq(products.salonId, c.get('salon').id)),
      });
      if (!product) throw new HTTPException(404, { message: 'Product not found' });
      const [updated] = await tx
        .update(products)
        .set({
          stockQuantity: sql`${products.stockQuantity} + ${body.quantityDelta}`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(products.id, product.id),
            eq(products.salonId, c.get('salon').id),
            body.quantityDelta < 0
              ? gte(products.stockQuantity, Math.abs(body.quantityDelta))
              : undefined,
          ),
        )
        .returning();
      if (!updated) throw new HTTPException(409, { message: 'insufficient_stock' });
      const [movement] = await tx
        .insert(inventoryMovements)
        .values({
          salonId: c.get('salon').id,
          productId: product.id,
          kind: body.kind,
          quantityDelta: body.quantityDelta,
          note: body.note,
        })
        .returning();
      return { product: updated, movement };
    });
    return c.json(result, 201);
  },
);

app.get('/operations/products/:id/movements', async (c) => {
  const product = await getDb().query.products.findFirst({
    where: and(eq(products.id, c.req.param('id')), eq(products.salonId, c.get('salon').id)),
  });
  if (!product) throw new HTTPException(404, { message: 'Product not found' });
  const movements = await getDb().query.inventoryMovements.findMany({
    where: eq(inventoryMovements.productId, product.id),
    orderBy: [desc(inventoryMovements.createdAt)],
    limit: 500,
  });
  return c.json({ product, movements });
});

app.put(
  '/operations/services/:serviceId/products',
  zValidator(
    'json',
    z.object({
      products: z.array(
        z.object({
          productId: z.string().uuid(),
          quantity: z.number().int().min(1).max(100_000),
        }),
      ),
    }),
  ),
  async (c) => {
    const db = getDb();
    const salonId = c.get('salon').id;
    const body = c.req.valid('json');
    const service = await db.query.services.findFirst({
      where: and(eq(services.id, c.req.param('serviceId')), eq(services.salonId, salonId)),
    });
    if (!service) throw new HTTPException(404, { message: 'Service not found' });
    const ids = [...new Set(body.products.map((row) => row.productId))];
    const validProducts = ids.length
      ? await db.query.products.findMany({
          where: and(eq(products.salonId, salonId), inArray(products.id, ids)),
        })
      : [];
    if (validProducts.length !== ids.length || ids.length !== body.products.length) {
      throw new HTTPException(400, { message: 'invalid_products' });
    }
    const usage = await db.transaction(async (tx) => {
      await tx.delete(serviceProductUsage).where(eq(serviceProductUsage.serviceId, service.id));
      if (body.products.length === 0) return [];
      return tx
        .insert(serviceProductUsage)
        .values(body.products.map((row) => ({ serviceId: service.id, ...row })))
        .returning();
    });
    return c.json({ usage });
  },
);

const saleItemSchema = z
  .object({
    serviceId: z.string().uuid().nullable().optional(),
    productId: z.string().uuid().nullable().optional(),
    description: z.string().trim().max(200).nullable().optional(),
    quantity: z.number().int().min(1).max(10_000).default(1),
    unitPriceCents: z.number().int().min(0).max(10_000_000).nullable().optional(),
  })
  .refine((item) => Boolean(item.serviceId || item.productId || item.description), {
    path: ['description'],
    message: 'An item needs a service, product or description',
  });

const createSaleSchema = z.object({
  salonClientId: z.string().uuid().nullable().optional(),
  bookingId: z.string().uuid().nullable().optional(),
  stylistId: z.string().uuid().nullable().optional(),
  items: z.array(saleItemSchema).min(1).max(100),
  discountCents: z.number().int().min(0).max(10_000_000).default(0),
  taxCents: z.number().int().min(0).max(10_000_000).default(0),
  tipCents: z.number().int().min(0).max(10_000_000).default(0),
});

app.get(
  '/operations/sales',
  zValidator(
    'query',
    z.object({
      status: z.enum(['draft', 'paid', 'partial', 'refunded', 'cancelled']).optional(),
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
    }),
  ),
  async (c) => {
    const query = c.req.valid('query');
    const rows = await getDb()
      .select({
        sale: sales,
        clientName: salonClients.name,
        stylistName: stylists.name,
      })
      .from(sales)
      .leftJoin(salonClients, eq(salonClients.id, sales.salonClientId))
      .leftJoin(stylists, eq(stylists.id, sales.stylistId))
      .where(
        and(
          eq(sales.salonId, c.get('salon').id),
          query.status ? eq(sales.status, query.status) : undefined,
          query.from ? gte(sales.createdAt, query.from) : undefined,
          query.to ? lte(sales.createdAt, query.to) : undefined,
        ),
      )
      .orderBy(desc(sales.createdAt));
    return c.json({ sales: rows });
  },
);

app.get('/operations/sales/:id', async (c) => {
  const db = getDb();
  const sale = await db.query.sales.findFirst({
    where: and(eq(sales.id, c.req.param('id')), eq(sales.salonId, c.get('salon').id)),
  });
  if (!sale) throw new HTTPException(404, { message: 'Sale not found' });
  const items = await db.query.saleItems.findMany({
    where: eq(saleItems.saleId, sale.id),
    orderBy: [asc(saleItems.id)],
  });
  return c.json({ sale, items });
});

app.delete('/operations/sales/:id', async (c) => {
  const [deleted] = await getDb()
    .delete(sales)
    .where(
      and(
        eq(sales.id, c.req.param('id')),
        eq(sales.salonId, c.get('salon').id),
        eq(sales.status, 'draft'),
      ),
    )
    .returning({ id: sales.id });
  if (!deleted) throw new HTTPException(404, { message: 'Draft sale not found' });
  return c.json({ deleted: true });
});

app.post('/operations/sales', zValidator('json', createSaleSchema), async (c) => {
  const db = getDb();
  const salon = c.get('salon');
  const body = c.req.valid('json');
  const serviceIds = [
    ...new Set(body.items.flatMap((item) => (item.serviceId ? [item.serviceId] : []))),
  ];
  const productIds = [
    ...new Set(body.items.flatMap((item) => (item.productId ? [item.productId] : []))),
  ];
  const [serviceRows, productRows, client, stylist, booking] = await Promise.all([
    serviceIds.length
      ? db.query.services.findMany({
          where: and(eq(services.salonId, salon.id), inArray(services.id, serviceIds)),
        })
      : Promise.resolve([]),
    productIds.length
      ? db.query.products.findMany({
          where: and(eq(products.salonId, salon.id), inArray(products.id, productIds)),
        })
      : Promise.resolve([]),
    body.salonClientId
      ? db.query.salonClients.findFirst({
          where: and(eq(salonClients.id, body.salonClientId), eq(salonClients.salonId, salon.id)),
        })
      : Promise.resolve(undefined),
    body.stylistId
      ? db.query.stylists.findFirst({
          where: and(eq(stylists.id, body.stylistId), eq(stylists.salonId, salon.id)),
        })
      : Promise.resolve(undefined),
    body.bookingId
      ? db.query.bookings.findFirst({
          where: and(eq(bookings.id, body.bookingId), eq(bookings.salonId, salon.id)),
        })
      : Promise.resolve(undefined),
  ]);
  if (serviceRows.length !== serviceIds.length || productRows.length !== productIds.length) {
    throw new HTTPException(400, { message: 'invalid_sale_items' });
  }
  if (body.salonClientId && !client) throw new HTTPException(404, { message: 'Client not found' });
  if (body.stylistId && !stylist) throw new HTTPException(404, { message: 'Stylist not found' });
  if (body.bookingId && !booking) throw new HTTPException(404, { message: 'Booking not found' });
  const serviceMap = new Map(serviceRows.map((row) => [row.id, row]));
  const productMap = new Map(productRows.map((row) => [row.id, row]));
  const normalizedItems = body.items.map((item) => {
    const service = item.serviceId ? serviceMap.get(item.serviceId) : undefined;
    const product = item.productId ? productMap.get(item.productId) : undefined;
    const unitPriceCents = item.unitPriceCents ?? service?.priceCents ?? product?.priceCents ?? 0;
    return {
      serviceId: item.serviceId ?? null,
      productId: item.productId ?? null,
      description: item.description || service?.name || product?.name || 'Concepto',
      quantity: item.quantity,
      unitPriceCents,
      totalCents: unitPriceCents * item.quantity,
    };
  });
  const subtotalCents = normalizedItems.reduce((sum, item) => sum + item.totalCents, 0);
  if (body.discountCents > subtotalCents) {
    throw new HTTPException(400, { message: 'discount_exceeds_subtotal' });
  }
  const totalCents = subtotalCents - body.discountCents + body.taxCents + body.tipCents;
  const result = await db.transaction(async (tx) => {
    const [sale] = await tx
      .insert(sales)
      .values({
        salonId: salon.id,
        salonClientId: body.salonClientId ?? booking?.salonClientId ?? null,
        bookingId: body.bookingId ?? null,
        stylistId: body.stylistId ?? booking?.stylistId ?? null,
        saleNumber: saleNumber(salon.slug),
        subtotalCents,
        discountCents: body.discountCents,
        taxCents: body.taxCents,
        tipCents: body.tipCents,
        totalCents,
      })
      .returning();
    if (!sale) throw new HTTPException(500, { message: 'sale_creation_failed' });
    const items = await tx
      .insert(saleItems)
      .values(normalizedItems.map((item) => ({ saleId: sale.id, ...item })))
      .returning();
    return { sale, items };
  });
  return c.json(result, 201);
});

app.post(
  '/operations/sales/:id/finalize',
  zValidator(
    'json',
    z.object({
      status: z.enum(['paid', 'partial']),
      paymentMethod: paymentMethodSchema,
      invoiceNumber: z.string().trim().max(80).nullable().optional(),
    }),
  ),
  async (c) => {
    const db = getDb();
    const salonId = c.get('salon').id;
    const body = c.req.valid('json');
    const sale = await db.query.sales.findFirst({
      where: and(eq(sales.id, c.req.param('id')), eq(sales.salonId, salonId)),
    });
    if (!sale) throw new HTTPException(404, { message: 'Sale not found' });
    if (sale.status !== 'draft')
      throw new HTTPException(409, { message: 'sale_already_finalized' });
    const items = await db.query.saleItems.findMany({ where: eq(saleItems.saleId, sale.id) });
    const productItems = items.filter((item) => item.productId);
    const result = await db
      .transaction(async (tx) => {
        for (const item of productItems) {
          const [product] = await tx
            .update(products)
            .set({
              stockQuantity: sql`${products.stockQuantity} - ${item.quantity}`,
              updatedAt: new Date(),
            })
            .where(
              and(
                eq(products.id, item.productId as string),
                eq(products.salonId, salonId),
                gte(products.stockQuantity, item.quantity),
              ),
            )
            .returning({ id: products.id });
          if (!product) {
            throw new HTTPException(409, { message: 'insufficient_stock' });
          }
          await tx.insert(inventoryMovements).values({
            salonId,
            productId: product.id,
            kind: 'sale',
            quantityDelta: -item.quantity,
            note: `Venta ${sale.saleNumber}`,
          });
        }
        const [updated] = await tx
          .update(sales)
          .set({
            status: body.status,
            paymentMethod: body.paymentMethod,
            invoiceNumber: body.invoiceNumber ?? null,
            paidAt: new Date(),
            updatedAt: new Date(),
          })
          .where(and(eq(sales.id, sale.id), eq(sales.status, 'draft')))
          .returning();
        if (!updated) throw new HTTPException(409, { message: 'sale_already_finalized' });
        return updated;
      })
      .catch((error: unknown) => {
        if (pgErrorCode(error) === '23505') {
          throw new HTTPException(409, { message: 'invoice_number_taken' });
        }
        throw error;
      });
    return c.json({ sale: result });
  },
);

app.post(
  '/operations/sales/:id/refund',
  zValidator(
    'json',
    z.object({
      amountCents: z.number().int().min(1).max(10_000_000),
      restock: z.boolean().default(false),
    }),
  ),
  async (c) => {
    const db = getDb();
    const salonId = c.get('salon').id;
    const body = c.req.valid('json');
    const updated = await db.transaction(async (tx) => {
      const [sale] = await tx
        .select()
        .from(sales)
        .where(and(eq(sales.id, c.req.param('id')), eq(sales.salonId, salonId)))
        .for('update');
      if (!sale || !['paid', 'partial', 'refunded'].includes(sale.status)) {
        throw new HTTPException(404, { message: 'Sale not found' });
      }
      const refundedCents = sale.refundedCents + body.amountCents;
      if (refundedCents > sale.totalCents) {
        throw new HTTPException(400, { message: 'refund_exceeds_total' });
      }
      if (body.restock && refundedCents !== sale.totalCents) {
        throw new HTTPException(400, { message: 'restock_requires_full_refund' });
      }
      const items = body.restock
        ? await tx.query.saleItems.findMany({ where: eq(saleItems.saleId, sale.id) })
        : [];
      if (body.restock && sale.refundedCents === 0) {
        for (const item of items.filter((row) => row.productId)) {
          const product = await tx.query.products.findFirst({
            where: and(eq(products.id, item.productId as string), eq(products.salonId, salonId)),
          });
          if (product) {
            await tx
              .update(products)
              .set({
                stockQuantity: sql`${products.stockQuantity} + ${item.quantity}`,
                updatedAt: new Date(),
              })
              .where(and(eq(products.id, product.id), eq(products.salonId, salonId)));
            await tx.insert(inventoryMovements).values({
              salonId,
              productId: product.id,
              kind: 'return',
              quantityDelta: item.quantity,
              note: `Devolución ${sale.saleNumber}`,
            });
          }
        }
      }
      const [row] = await tx
        .update(sales)
        .set({
          refundedCents,
          status: refundedCents === sale.totalCents ? 'refunded' : sale.status,
          updatedAt: new Date(),
        })
        .where(and(eq(sales.id, sale.id), eq(sales.salonId, salonId)))
        .returning();
      return row;
    });
    return c.json({ sale: updated });
  },
);

async function cashSessionSummary(sessionId: string, salonId: string) {
  const db = getDb();
  const session = await db.query.cashSessions.findFirst({
    where: and(eq(cashSessions.id, sessionId), eq(cashSessions.salonId, salonId)),
  });
  if (!session) return null;
  const [movements, saleRows] = await Promise.all([
    db.query.cashMovements.findMany({ where: eq(cashMovements.cashSessionId, session.id) }),
    db.query.sales.findMany({
      where: and(
        eq(sales.salonId, session.salonId),
        eq(sales.paymentMethod, 'cash'),
        inArray(sales.status, ['paid', 'partial']),
        gte(sales.paidAt, session.openedAt),
        session.closedAt ? lte(sales.paidAt, session.closedAt) : undefined,
      ),
    }),
  ]);
  const manualCents = movements.reduce((sum, movement) => sum + movement.amountCents, 0);
  const cashSalesCents = saleRows.reduce(
    (sum, sale) => sum + sale.totalCents - sale.refundedCents,
    0,
  );
  return {
    session,
    movements,
    cashSalesCents,
    manualCents,
    expectedCents: session.openingBalanceCents + cashSalesCents + manualCents,
  };
}

app.get('/operations/cash-sessions', async (c) => {
  const sessions = await getDb().query.cashSessions.findMany({
    where: eq(cashSessions.salonId, c.get('salon').id),
    orderBy: [desc(cashSessions.openedAt)],
    limit: 100,
  });
  const current = sessions.find((session) => session.status === 'open');
  return c.json({
    sessions,
    current: current ? await cashSessionSummary(current.id, c.get('salon').id) : null,
  });
});

app.post(
  '/operations/cash-sessions',
  zValidator(
    'json',
    z.object({
      openingBalanceCents: z.number().int().min(0).max(100_000_000),
      note: z.string().trim().max(500).nullable().optional(),
    }),
  ),
  async (c) => {
    const db = getDb();
    const salonId = c.get('salon').id;
    const open = await db.query.cashSessions.findFirst({
      where: and(eq(cashSessions.salonId, salonId), eq(cashSessions.status, 'open')),
    });
    if (open) throw new HTTPException(409, { message: 'cash_session_already_open' });
    let session: typeof cashSessions.$inferSelect | undefined;
    try {
      [session] = await db
        .insert(cashSessions)
        .values({ salonId, ...c.req.valid('json') })
        .returning();
    } catch (error) {
      const code =
        (error as { cause?: { code?: string }; code?: string }).cause?.code ??
        (error as { code?: string }).code;
      if (code === '23505') {
        throw new HTTPException(409, { message: 'cash_session_already_open' });
      }
      throw error;
    }
    return c.json({ session }, 201);
  },
);

app.post(
  '/operations/cash-sessions/:id/movements',
  zValidator(
    'json',
    z.object({
      amountCents: z
        .number()
        .int()
        .min(-100_000_000)
        .max(100_000_000)
        .refine((value) => value !== 0),
      reason: z.string().trim().min(1).max(300),
    }),
  ),
  async (c) => {
    const db = getDb();
    const session = await db.query.cashSessions.findFirst({
      where: and(
        eq(cashSessions.id, c.req.param('id')),
        eq(cashSessions.salonId, c.get('salon').id),
        eq(cashSessions.status, 'open'),
      ),
    });
    if (!session) throw new HTTPException(404, { message: 'Open cash session not found' });
    const [movement] = await db
      .insert(cashMovements)
      .values({ cashSessionId: session.id, ...c.req.valid('json') })
      .returning();
    return c.json({ movement }, 201);
  },
);

app.post(
  '/operations/cash-sessions/:id/close',
  zValidator(
    'json',
    z.object({
      actualClosingCents: z.number().int().min(0).max(100_000_000),
      note: z.string().trim().max(500).nullable().optional(),
    }),
  ),
  async (c) => {
    const summary = await cashSessionSummary(c.req.param('id'), c.get('salon').id);
    if (summary?.session.status !== 'open') {
      throw new HTTPException(404, { message: 'Open cash session not found' });
    }
    const body = c.req.valid('json');
    const [session] = await getDb()
      .update(cashSessions)
      .set({
        status: 'closed',
        expectedClosingCents: summary.expectedCents,
        actualClosingCents: body.actualClosingCents,
        note: body.note ?? summary.session.note,
        closedAt: new Date(),
      })
      .where(and(eq(cashSessions.id, summary.session.id), eq(cashSessions.status, 'open')))
      .returning();
    if (!session) throw new HTTPException(409, { message: 'cash_session_already_closed' });
    return c.json({
      session,
      differenceCents: body.actualClosingCents - summary.expectedCents,
    });
  },
);

export const adminOperationsRoutes = app;
