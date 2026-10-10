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
  'activate',
  'acceso',
  'app',
  'cliente',
  'cuenta',
  'mis-reservas',
  'trabajador',
  'recuperar-contrasena',
  'nueva-contrasena',
  'legal',
  'negocio',
  'my',
  'superadmin',
] as const;

export const slugSchema = z
  .string()
  .min(3)
  .max(40)
  .regex(/^[a-z0-9-]+$/, 'Only lowercase letters, numbers and hyphens')
  .refine((s) => !(RESERVED_SLUGS as readonly string[]).includes(s), 'Reserved slug');

export const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:mm');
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
  assignmentStrategy: z.enum(['balanced', 'round_robin', 'least_busy', 'manual']).optional(),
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
  monthlyTargetCents: z.number().int().min(0).nullable().optional(),
  allowWalkIns: z.boolean().optional(),
  employmentStartedAt: dateSchema.nullable().optional(),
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
  description: z.string().trim().max(600).nullable().optional(),
  category: z.string().trim().max(60).nullable().optional(),
  imageUrl: z.string().trim().url().max(500).nullable().optional(),
  kind: z.enum(['standard', 'combo']).optional(),
  minCancellationHours: z.number().int().min(0).max(168).nullable().optional(),
  intakePrompt: z.string().trim().max(280).nullable().optional(),
  rebookIntervalWeeks: z.number().int().min(1).max(104).nullable().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).optional(),
});

export const serviceOptionSchema = z
  .object({
    id: z.string().uuid().optional(),
    kind: z.enum(['variant', 'extra']),
    name: z.string().trim().min(1).max(80),
    durationMinutes: z
      .number()
      .int()
      .min(0)
      .max(480)
      .refine((n) => n % 5 === 0, 'Must be a multiple of 5'),
    priceCents: z.number().int().min(0).max(1_000_000),
    isDefault: z.boolean().optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(0).optional(),
  })
  .refine((value) => value.kind !== 'variant' || value.durationMinutes >= 5, {
    path: ['durationMinutes'],
    message: 'A variant must last at least 5 minutes',
  });

export const serviceConfigurationSchema = z.object({
  service: serviceSchema,
  /** Recalculate combo duration and price from its components. */
  autoTotals: z.boolean().optional(),
  options: z.array(serviceOptionSchema).max(50).optional(),
  comboServiceIds: z.array(z.string().uuid()).max(20).optional(),
  stylistIds: z.array(z.string().uuid()).max(100).optional(),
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

/** Initial provisioning is always Free. Upgrade happens only through billing. */
export const onboardingSchema = z
  .object({
    salon: salonSchema.pick({ name: true, slug: true, address: true, phone: true }).strict(),
    openingHours: weeklyHoursSchema.refine((days) => days.length > 0, 'Opening hours required'),
    stylist: stylistSchema.pick({ name: true }).strict(),
    service: serviceSchema.pick({ name: true, durationMinutes: true, priceCents: true }).strict(),
  })
  .strict();

export const availabilityQuerySchema = z.object({
  serviceId: z.string().uuid(),
  date: dateSchema,
  stylistId: z.string().uuid().optional(),
  /** Comma-separated service option ids, convenient for URL query strings. */
  optionIds: z
    .string()
    .optional()
    .transform((value) => (value ? value.split(',').filter(Boolean) : []))
    .pipe(z.array(z.string().uuid()).max(20)),
  holdToken: z.string().min(16).max(200).optional(),
});

export const createBookingSchema = z.object({
  slug: z.string().min(1),
  serviceId: z.string().uuid(),
  /** Omitted or null = "any stylist". */
  stylistId: z.string().uuid().nullable().optional(),
  date: dateSchema,
  /** "HH:mm" local salon time. */
  time: timeSchema,
  /** Optional when the authenticated profile already contains the value. */
  customerName: z.string().trim().min(2).max(80).optional(),
  customerPhone: z.string().trim().min(6).max(32).optional(),
  // The authenticated customer profile is backfilled from these contact fields
  // on the first booking. Email comes from Auth when available.
  customerEmail: z.string().trim().email().max(120).optional().nullable(),
  optionIds: z.array(z.string().uuid()).max(20).optional(),
  promotionId: z.string().uuid().nullable().optional(),
  intakeResponse: z.string().trim().max(1200).nullable().optional(),
  referralCode: z.string().trim().max(32).nullable().optional(),
  holdToken: z.string().min(16).max(200).nullable().optional(),
  lang: z.enum(['ca', 'es']).optional(),
});

export const waitlistJoinSchema = z
  .object({
    slug: z.string().min(1),
    serviceId: z.string().uuid(),
    optionIds: z.array(z.string().uuid()).max(20).optional(),
    preferredStylistId: z.string().uuid().nullable().optional(),
    date: dateSchema,
    dateTo: dateSchema.optional(),
    timeFrom: timeSchema.nullable().optional(),
    timeTo: timeSchema.nullable().optional(),
    lang: z.enum(['ca', 'es']).optional(),
  })
  .refine((value) => !value.dateTo || value.dateTo >= value.date, {
    path: ['dateTo'],
    message: 'dateTo must be on or after date',
  })
  .refine(
    (value) =>
      (value.timeFrom == null && value.timeTo == null) ||
      (value.timeFrom != null && value.timeTo != null && value.timeTo > value.timeFrom),
    { path: ['timeTo'], message: 'A valid complete time range is required' },
  );

export const promotionFieldsSchema = z.object({
  serviceId: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(2).max(100),
  kind: z.enum(['low_demand', 'last_minute', 'manual']),
  discountPercent: z.number().int().min(1).max(100).nullable().optional(),
  discountCents: z.number().int().min(1).max(1_000_000).nullable().optional(),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  startsAtTime: timeSchema.nullable().optional(),
  endsAtTime: timeSchema.nullable().optional(),
  startsOn: dateSchema.nullable().optional(),
  endsOn: dateSchema.nullable().optional(),
  maxLeadHours: z.number().int().min(1).max(720).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const promotionSchema = promotionFieldsSchema
  .refine(
    (value) =>
      (value.discountPercent != null && value.discountCents == null) ||
      (value.discountCents != null && value.discountPercent == null),
    { path: ['discountPercent'], message: 'Choose exactly one discount type' },
  )
  .refine(
    (value) => !value.startsAtTime || !value.endsAtTime || value.endsAtTime > value.startsAtTime,
    { path: ['endsAtTime'], message: 'End time must be after start time' },
  )
  .refine((value) => !value.startsOn || !value.endsOn || value.endsOn >= value.startsOn, {
    path: ['endsOn'],
    message: 'End date must be on or after start date',
  });

export type SalonInput = z.infer<typeof salonSchema>;
export type StylistInput = z.infer<typeof stylistSchema>;
export type ServiceInput = z.infer<typeof serviceSchema>;
export type ServiceOptionInput = z.infer<typeof serviceOptionSchema>;
export type ServiceConfigurationInput = z.infer<typeof serviceConfigurationSchema>;
export type PromotionInput = z.infer<typeof promotionSchema>;
export type DayHoursInput = z.infer<typeof dayHoursSchema>;
export type WeeklyHoursInput = z.infer<typeof weeklyHoursSchema>;
export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type WaitlistJoinInput = z.infer<typeof waitlistJoinSchema>;
