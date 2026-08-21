import { z } from 'zod';

/** Slugs that collide with app routes and can never be salon slugs. */
export const RESERVED_SLUGS = [
  'login',
  'register',
  'panel',
  'onboarding',
  'b',
  'api',
  'admin',
  'assets',
  'auth',
  'my',
  'superadmin',
] as const;

export const slugSchema = z
  .string()
  .min(3)
  .max(40)
  .regex(/^[a-z0-9-]+$/, 'Only lowercase letters, numbers and hyphens')
  .refine((s) => !(RESERVED_SLUGS as readonly string[]).includes(s), 'Reserved slug');

const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:mm');
export const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');

// ── Discount codes ───────────────────────────────────────────────────────────

export const discountCodeSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(3)
      .max(32)
      .regex(/^[A-Za-z0-9_-]+$/, 'Letters, numbers, - and _ only')
      .transform((s) => s.toUpperCase()),
    kind: z.enum(['percent', 'fixed']),
    /** percent → 1-100; fixed → cents off (>0). */
    value: z.number().int().positive(),
    durationMonths: z.number().int().positive().nullable().optional(),
    maxRedemptions: z.number().int().positive().nullable().optional(),
    expiresAt: z.string().datetime().nullable().optional(),
  })
  .refine((d) => d.kind !== 'percent' || d.value <= 100, {
    message: 'Percent must be 1-100',
    path: ['value'],
  });

export type DiscountCodeInput = z.infer<typeof discountCodeSchema>;

/** Pure discount math, shared by checkout and the recurring billing loop. */
export function applyDiscount(
  amountCents: number,
  discount: { kind: 'percent' | 'fixed'; value: number },
): { finalCents: number; discountCents: number } {
  const off =
    discount.kind === 'percent'
      ? Math.round((amountCents * Math.min(100, discount.value)) / 100)
      : Math.min(amountCents, discount.value);
  const finalCents = Math.max(0, amountCents - off);
  return { finalCents, discountCents: amountCents - finalCents };
}

export const salonSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: slugSchema,
  address: z.string().trim().max(160).optional().nullable(),
  phone: z.string().trim().max(32).optional().nullable(),
  // Public profile extras. logoUrl is set by the upload endpoint, not here.
  publicNotice: z.string().trim().max(280).optional().nullable(),
  instagram: z.string().trim().max(40).optional().nullable(),
  isPublic: z.boolean().optional(),
  googleReviewUrl: z.string().trim().url().max(300).optional().nullable(),
});

export const salonUpdateSchema = salonSchema.partial();

/** Invoicing identity. Andorra (AD): NRT + parròquia; Spain (ES): NIF + provincia. */
export const billingInfoSchema = z.object({
  billingCountry: z.enum(['AD', 'ES']),
  billingName: z.string().trim().max(120).optional().nullable(),
  billingTaxId: z.string().trim().max(40).optional().nullable(),
  billingParish: z.string().trim().max(60).optional().nullable(),
  billingAddress: z.string().trim().max(160).optional().nullable(),
  billingCity: z.string().trim().max(80).optional().nullable(),
  billingZip: z.string().trim().max(12).optional().nullable(),
});

export const stylistSchema = z.object({
  name: z.string().trim().min(1).max(60),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).optional(),
  minCancellationHours: z.number().int().min(0).max(168).nullable().optional(),
  bookingAdvanceDays: z.number().int().min(1).max(365).nullable().optional(),
  maxCustomerBookingsPerDay: z.number().int().min(1).max(20).nullable().optional(),
  notifyNewBooking: z.boolean().optional(),
  notifyCancellation: z.boolean().optional(),
});

export const serviceSchema = z.object({
  name: z.string().trim().min(2).max(80),
  durationMinutes: z
    .number()
    .int()
    .min(5)
    .max(480)
    .refine((n) => n % 5 === 0, 'Must be a multiple of 5'),
  priceCents: z.number().int().min(0).max(1_000_000),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).optional(),
});

export const dayHoursSchema = z
  .object({
    weekday: z.number().int().min(0).max(6),
    opensAt: timeSchema,
    closesAt: timeSchema,
    breakStartsAt: timeSchema.nullable().optional(),
    breakEndsAt: timeSchema.nullable().optional(),
  })
  .refine((d) => d.opensAt < d.closesAt, { message: 'opensAt must be before closesAt' })
  .refine((d) => (d.breakStartsAt == null) === (d.breakEndsAt == null), {
    message: 'Break needs both start and end',
  })
  .refine(
    (d) =>
      d.breakStartsAt == null ||
      d.breakEndsAt == null ||
      (d.breakStartsAt < d.breakEndsAt &&
        d.breakStartsAt >= d.opensAt &&
        d.breakEndsAt <= d.closesAt),
    { message: 'Break must fit within opening hours' },
  );

export const weeklyHoursSchema = z
  .array(dayHoursSchema)
  .max(7)
  .refine((days) => new Set(days.map((d) => d.weekday)).size === days.length, 'Duplicate weekday');

export const availabilityQuerySchema = z.object({
  serviceId: z.string().uuid(),
  date: dateSchema,
  stylistId: z.string().uuid().optional(),
});

export const createBookingSchema = z.object({
  slug: z.string().min(1),
  serviceId: z.string().uuid(),
  /** Omitted or null = "any stylist". */
  stylistId: z.string().uuid().nullable().optional(),
  date: dateSchema,
  /** "HH:mm" local salon time. */
  time: timeSchema,
  customerName: z.string().trim().min(2).max(80),
  customerPhone: z.string().trim().min(6).max(32),
  // The authenticated customer profile is backfilled from these contact fields
  // on the first booking. Email comes from Auth when available.
  customerEmail: z.string().trim().email().max(120).optional().nullable(),
  lang: z.enum(['ca', 'es']).optional(),
});

export const waitlistJoinSchema = z.object({
  slug: z.string().min(1),
  serviceId: z.string().uuid(),
  preferredStylistId: z.string().uuid().nullable().optional(),
  date: dateSchema,
  lang: z.enum(['ca', 'es']).optional(),
});

export type SalonInput = z.infer<typeof salonSchema>;
export type StylistInput = z.infer<typeof stylistSchema>;
export type ServiceInput = z.infer<typeof serviceSchema>;
export type DayHoursInput = z.infer<typeof dayHoursSchema>;
export type WeeklyHoursInput = z.infer<typeof weeklyHoursSchema>;
export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type WaitlistJoinInput = z.infer<typeof waitlistJoinSchema>;
