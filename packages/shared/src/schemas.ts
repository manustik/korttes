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
] as const;

export const slugSchema = z
  .string()
  .min(3)
  .max(40)
  .regex(/^[a-z0-9-]+$/, 'Only lowercase letters, numbers and hyphens')
  .refine((s) => !(RESERVED_SLUGS as readonly string[]).includes(s), 'Reserved slug');

const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:mm');
export const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');

export const salonSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: slugSchema,
  address: z.string().trim().max(160).optional().nullable(),
  phone: z.string().trim().max(32).optional().nullable(),
});

export const salonUpdateSchema = salonSchema.partial();

export const stylistSchema = z.object({
  name: z.string().trim().min(1).max(60),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).optional(),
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
  // Clients don't register: the booking only needs name + phone. The cancel
  // link is delivered by SMS. Email is optional (kept for future use).
  customerEmail: z.string().trim().email().max(120).optional().nullable(),
  lang: z.enum(['ca', 'es']).optional(),
});

export type SalonInput = z.infer<typeof salonSchema>;
export type StylistInput = z.infer<typeof stylistSchema>;
export type ServiceInput = z.infer<typeof serviceSchema>;
export type DayHoursInput = z.infer<typeof dayHoursSchema>;
export type WeeklyHoursInput = z.infer<typeof weeklyHoursSchema>;
export type CreateBookingInput = z.infer<typeof createBookingSchema>;
