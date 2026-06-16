import {
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  smallint,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const bookingStatus = pgEnum('booking_status', ['confirmed', 'cancelled']);
export const subscriptionStatus = pgEnum('subscription_status', [
  'none',
  'active',
  'past_due',
  'canceled',
]);
export const paymentStatus = pgEnum('payment_status', ['pending', 'paid', 'failed']);
export const paymentKind = pgEnum('payment_kind', ['initial', 'recurring']);

/** One Supabase auth user owns exactly one salon (MVP). */
export const salons = pgTable('salons', {
  id: uuid('id').primaryKey().defaultRandom(),
  authUserId: uuid('auth_user_id').notNull().unique(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  address: text('address'),
  phone: text('phone'),
  timezone: text('timezone').notNull().default('Europe/Madrid'),
  slotGranularityMinutes: integer('slot_granularity_minutes').notNull().default(15),
  // ── Billing (Redsys subscription) ──────────────────────────────────────────
  subscriptionStatus: subscriptionStatus('subscription_status').notNull().default('none'),
  /** Redsys stored-card reference (DS_MERCHANT_IDENTIFIER) for recurring charges. */
  cardToken: text('card_token'),
  /** Initial COF transaction id, chained on every recurring charge. */
  cardCofTxnid: text('card_cof_txnid'),
  cardBrand: text('card_brand'),
  cardLast4: text('card_last4'),
  /** Paid-through date; the recurring loop charges when this passes. */
  currentPeriodEnd: timestamp('current_period_end', { withTimezone: true }),
  canceledAt: timestamp('canceled_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Audit trail of every Redsys charge attempt. */
export const payments = pgTable(
  'payments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    /** Redsys order id (4 numeric + up to 8 alphanumeric), unique per charge. */
    order: text('order').notNull().unique(),
    amountCents: integer('amount_cents').notNull(),
    currency: text('currency').notNull().default('EUR'),
    status: paymentStatus('status').notNull().default('pending'),
    kind: paymentKind('kind').notNull(),
    /** Redsys Ds_Response code (0-99 = authorized). */
    responseCode: text('response_code'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    paidAt: timestamp('paid_at', { withTimezone: true }),
  },
  (t) => [index('payments_salon_idx').on(t.salonId)],
);

/** Stylists inherit the salon opening hours; isActive hides them (holidays). */
export const stylists = pgTable(
  'stylists',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('stylists_salon_idx').on(t.salonId)],
);

export const services = pgTable(
  'services',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    durationMinutes: integer('duration_minutes').notNull(),
    priceCents: integer('price_cents').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('services_salon_idx').on(t.salonId)],
);

/** End clients with an account (optional — guests book without one). */
export const customers = pgTable('customers', {
  id: uuid('id').primaryKey().defaultRandom(),
  authUserId: uuid('auth_user_id').notNull().unique(),
  name: text('name'),
  email: text('email'),
  phone: text('phone'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Weekday uses JS Date.getDay() convention: 0=Sunday … 6=Saturday. No row = closed. */
export const openingHours = pgTable(
  'opening_hours',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    weekday: smallint('weekday').notNull(),
    opensAt: time('opens_at').notNull(),
    closesAt: time('closes_at').notNull(),
    breakStartsAt: time('break_starts_at'),
    breakEndsAt: time('break_ends_at'),
  },
  (t) => [uniqueIndex('opening_hours_salon_weekday_idx').on(t.salonId, t.weekday)],
);

export const bookings = pgTable(
  'bookings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    stylistId: uuid('stylist_id')
      .notNull()
      .references(() => stylists.id),
    serviceId: uuid('service_id')
      .notNull()
      .references(() => services.id),
    customerName: text('customer_name').notNull(),
    customerPhone: text('customer_phone').notNull(),
    customerEmail: text('customer_email'),
    /** Language the customer used while booking; drives SMS copy. */
    customerLang: text('customer_lang').notNull().default('ca'),
    /** Set when the 24h reminder SMS has been sent (idempotency guard). */
    reminderSentAt: timestamp('reminder_sent_at', { withTimezone: true }),
    /** Optional account link; guests keep it null. Claimed via cancelToken. */
    customerId: uuid('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    status: bookingStatus('status').notNull().default('confirmed'),
    cancelToken: text('cancel_token').notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('bookings_salon_starts_idx').on(t.salonId, t.startsAt),
    index('bookings_stylist_starts_idx').on(t.stylistId, t.startsAt),
  ],
);

export type Salon = typeof salons.$inferSelect;
export type Customer = typeof customers.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type Stylist = typeof stylists.$inferSelect;
export type Service = typeof services.$inferSelect;
export type OpeningHour = typeof openingHours.$inferSelect;
export type Booking = typeof bookings.$inferSelect;
