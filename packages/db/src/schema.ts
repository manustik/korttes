import {
  boolean,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const bookingStatus = pgEnum('booking_status', ['confirmed', 'cancelled', 'no_show']);
export const cancellationActor = pgEnum('cancellation_actor', ['customer', 'salon', 'system']);
export const waitlistStatus = pgEnum('waitlist_status', [
  'active',
  'notified',
  'booked',
  'cancelled',
  'expired',
]);
export const subscriptionStatus = pgEnum('subscription_status', [
  'none',
  'active',
  'past_due',
  'canceled',
]);
export const paymentStatus = pgEnum('payment_status', ['pending', 'paid', 'failed']);
export const paymentKind = pgEnum('payment_kind', ['initial', 'recurring']);
export const discountKind = pgEnum('discount_kind', ['percent', 'fixed']);

/** Discount codes created by the superadmin and applied at subscription checkout. */
export const discountCodes = pgTable('discount_codes', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: text('code').notNull().unique(),
  kind: discountKind('kind').notNull(),
  /** percent → 0-100; fixed → cents off. */
  value: integer('value').notNull(),
  /** How many charges it applies to: null = forever, 1 = first charge only, N = first N. */
  durationMonths: integer('duration_months'),
  /** Max total redemptions across all salons; null = unlimited. */
  maxRedemptions: integer('max_redemptions'),
  timesRedeemed: integer('times_redeemed').notNull().default(0),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** One Supabase auth user owns exactly one salon (MVP). */
export const salons = pgTable('salons', {
  id: uuid('id').primaryKey().defaultRandom(),
  authUserId: uuid('auth_user_id').notNull().unique(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  address: text('address'),
  phone: text('phone'),
  // ── Public profile (shown on the booking page) ──────────────────────────────
  /** Logo URL (uploaded to Supabase Storage via POST /admin/logo). */
  logoUrl: text('logo_url'),
  /** Optional notice shown to clients on the public page (e.g. "no card payments"). */
  publicNotice: text('public_notice'),
  /** Instagram handle (without @). */
  instagram: text('instagram'),
  /** Owner can hide the public booking page even while subscribed. */
  isPublic: boolean('is_public').notNull().default(true),
  timezone: text('timezone').notNull().default('Europe/Madrid'),
  slotGranularityMinutes: integer('slot_granularity_minutes').notNull().default(15),
  // ── Billing ─────────────────────────────────────────────────────────────────
  subscriptionStatus: subscriptionStatus('subscription_status').notNull().default('none'),
  /** Stripe objects are the source of truth while Stripe Billing is enabled. */
  stripeCustomerId: text('stripe_customer_id').unique(),
  stripeSubscriptionId: text('stripe_subscription_id').unique(),
  stripePriceId: text('stripe_price_id'),
  stripeSubscriptionStatus: text('stripe_subscription_status'),
  stripeCancelAtPeriodEnd: boolean('stripe_cancel_at_period_end').notNull().default(false),
  // Legacy Redsys fields retained so existing migration history remains reversible.
  /** Redsys stored-card reference (DS_MERCHANT_IDENTIFIER) for recurring charges. */
  cardToken: text('card_token'),
  /** Initial COF transaction id, chained on every recurring charge. */
  cardCofTxnid: text('card_cof_txnid'),
  cardBrand: text('card_brand'),
  cardLast4: text('card_last4'),
  /** Paid-through date; the recurring loop charges when this passes. */
  currentPeriodEnd: timestamp('current_period_end', { withTimezone: true }),
  canceledAt: timestamp('canceled_at', { withTimezone: true }),
  /** Applied discount code + how many remaining charges it still discounts (null = ∞). */
  discountCodeId: uuid('discount_code_id').references(() => discountCodes.id, {
    onDelete: 'set null',
  }),
  discountChargesRemaining: integer('discount_charges_remaining'),
  // ── Invoicing identity (Andorra-first: NRT + parròquia; ES: NIF + provincia) ─
  /** 'AD' (Andorra) or 'ES' (Spain) — drives which fiscal fields/labels apply. */
  billingCountry: text('billing_country').notNull().default('AD'),
  /** Legal/company name on the invoice. */
  billingName: text('billing_name'),
  /** Tax id: NRT in Andorra, NIF/CIF in Spain. */
  billingTaxId: text('billing_tax_id'),
  /** Parròquia in Andorra, provincia in Spain. */
  billingParish: text('billing_parish'),
  billingAddress: text('billing_address'),
  billingCity: text('billing_city'),
  billingZip: text('billing_zip'),
  // ── Referrals ───────────────────────────────────────────────────────────────
  /** This salon's own shareable referral code (lazily generated). */
  referralCode: text('referral_code').unique(),
  /** Code this salon signed up with; cleared once the reward is granted. */
  referredByCode: text('referred_by_code'),
  // ── Loyalty (opt-in; the salon defines the reward) ──────────────────────────
  loyaltyEnabled: boolean('loyalty_enabled').notNull().default(false),
  /** Visits needed for one reward. */
  loyaltyThreshold: integer('loyalty_threshold'),
  /** Free-text reward the salon grants (e.g. "Un corte gratis"). */
  loyaltyReward: text('loyalty_reward'),
  /** Salon's Google review link; happy customers are funneled here. */
  googleReviewUrl: text('google_review_url'),
  /** Weeks after a visit to nudge a rebooking (null = off). */
  rebookIntervalWeeks: integer('rebook_interval_weeks'),
  // ── Protection (anti-abuse) ─────────────────────────────────────────────────
  /** After this many no-shows the customer is auto-blocked from booking (null = off). */
  maxNoShows: integer('max_no_shows').default(3),
  /** Max upcoming bookings a customer may hold at once (null = unlimited). */
  maxActiveBookings: integer('max_active_bookings').default(3),
  /** Whether customers can book for the current day. */
  allowSameDay: boolean('allow_same_day').notNull().default(true),
  /** Minimum notice required for customers to cancel or move an appointment. */
  minCancellationHours: integer('min_cancellation_hours').notNull().default(2),
  /** Whether customers may move their own upcoming appointments. */
  allowCustomerReschedule: boolean('allow_customer_reschedule').notNull().default(true),
  /** Optional message shown to blocked/sanctioned customers. */
  sanctionMessage: text('sanction_message'),
  /** Random code for the worker invitation link (regeneratable, null = none). */
  workerInviteCode: text('worker_invite_code'),
  /** When the owner accepted the terms & privacy policy (set at signup). */
  acceptedTermsAt: timestamp('accepted_terms_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Worker (barber) account — a third role, independent of salon owners and clients. */
export const workers = pgTable('workers', {
  id: uuid('id').primaryKey().defaultRandom(),
  authUserId: uuid('auth_user_id').notNull().unique(),
  /** Short human-shareable code a salon uses to add the worker to its team. */
  uid: text('uid').notNull().unique(),
  name: text('name'),
  photoUrl: text('photo_url'),
  /** When the worker accepted the terms & privacy policy (set at signup). */
  acceptedTermsAt: timestamp('accepted_terms_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
export type Worker = typeof workers.$inferSelect;

/** Ad-hoc time blocks on the agenda (one-off; recurring breaks live in
 *  stylist_hours). stylistId null = the whole salon is blocked. */
export const timeBlocks = pgTable(
  'time_blocks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    stylistId: uuid('stylist_id').references(() => stylists.id, { onDelete: 'cascade' }),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    reason: text('reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('time_blocks_salon_starts_idx').on(t.salonId, t.startsAt)],
);
export type TimeBlock = typeof timeBlocks.$inferSelect;

/** Web Push subscriptions — one row per browser/device for an auth user. */
export const pushSubscriptions = pgTable(
  'push_subscriptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    authUserId: uuid('auth_user_id').notNull(),
    endpoint: text('endpoint').notNull().unique(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('push_subscriptions_user_idx').on(t.authUserId)],
);
export type PushSubscription = typeof pushSubscriptions.$inferSelect;

/** Referral rewards: a referrer earns a free month when a referred salon pays
 *  its first subscription. One reward per referred salon (unique). */
export const referrals = pgTable('referrals', {
  id: uuid('id').primaryKey().defaultRandom(),
  referrerSalonId: uuid('referrer_salon_id')
    .notNull()
    .references(() => salons.id, { onDelete: 'cascade' }),
  referredSalonId: uuid('referred_salon_id')
    .notNull()
    .unique()
    .references(() => salons.id, { onDelete: 'cascade' }),
  rewardedAt: timestamp('rewarded_at', { withTimezone: true }).notNull().defaultNow(),
});
export type Referral = typeof referrals.$inferSelect;

/** One row per loyalty reward the salon has granted to a customer. */
export const loyaltyRedemptions = pgTable(
  'loyalty_redemptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    redeemedAt: timestamp('redeemed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('loyalty_redemptions_salon_customer_idx').on(t.salonId, t.customerId)],
);
export type LoyaltyRedemption = typeof loyaltyRedemptions.$inferSelect;

/** Customer ratings after a visit (≥4 funneled to Google; ≤3 kept private). */
export const reviews = pgTable(
  'reviews',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    bookingId: uuid('booking_id')
      .notNull()
      .unique()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    rating: smallint('rating').notNull(),
    comment: text('comment'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('reviews_salon_idx').on(t.salonId)],
);
export type Review = typeof reviews.$inferSelect;

/** Per-stylist weekly hours. No rows for a stylist = they follow the salon hours. */
export const stylistHours = pgTable(
  'stylist_hours',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    stylistId: uuid('stylist_id')
      .notNull()
      .references(() => stylists.id, { onDelete: 'cascade' }),
    weekday: smallint('weekday').notNull(),
    opensAt: time('opens_at').notNull(),
    closesAt: time('closes_at').notNull(),
    breakStartsAt: time('break_starts_at'),
    breakEndsAt: time('break_ends_at'),
  },
  (t) => [uniqueIndex('stylist_hours_stylist_weekday_idx').on(t.stylistId, t.weekday)],
);
export type StylistHour = typeof stylistHours.$inferSelect;

/** Specific dates a salon is closed (holidays / one-off closures). */
export const salonClosures = pgTable(
  'salon_closures',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    date: date('date').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('salon_closures_salon_date_idx').on(t.salonId, t.date)],
);
export type SalonClosure = typeof salonClosures.$inferSelect;

/** Which stylists perform a given service. No rows for a service = every stylist does it. */
export const serviceStylists = pgTable(
  'service_stylists',
  {
    serviceId: uuid('service_id')
      .notNull()
      .references(() => services.id, { onDelete: 'cascade' }),
    stylistId: uuid('stylist_id')
      .notNull()
      .references(() => stylists.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.serviceId, t.stylistId] })],
);

/** Customers a salon has blocked from online booking (auto after N no-shows, or manual). */
export const salonBlocks = pgTable(
  'salon_blocks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('salon_blocks_salon_customer_idx').on(t.salonId, t.customerId)],
);
export type SalonBlock = typeof salonBlocks.$inferSelect;

/** Free-text note a salon keeps on one of its customers (CRM). */
export const customerNotes = pgTable(
  'customer_notes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    note: text('note').notNull().default(''),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('customer_notes_salon_customer_idx').on(t.salonId, t.customerId)],
);
export type CustomerNote = typeof customerNotes.$inferSelect;

/** Audit trail of subscription charge attempts from any payment provider. */
export const payments = pgTable(
  'payments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    /** Provider invoice/order identifier, unique per charge. */
    order: text('order').notNull().unique(),
    provider: text('provider').notNull().default('stripe'),
    amountCents: integer('amount_cents').notNull(),
    currency: text('currency').notNull().default('EUR'),
    status: paymentStatus('status').notNull().default('pending'),
    kind: paymentKind('kind').notNull(),
    /** Provider-specific status/response code. */
    responseCode: text('response_code'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    paidAt: timestamp('paid_at', { withTimezone: true }),
  },
  (t) => [index('payments_salon_idx').on(t.salonId)],
);

/** Stripe webhook idempotency ledger. A failed handler deletes its claim so a
 * later Stripe retry can process the event again. */
export const stripeEvents = pgTable('stripe_events', {
  id: text('id').primaryKey(),
  eventType: text('event_type').notNull(),
  objectId: text('object_id'),
  processedAt: timestamp('processed_at', { withTimezone: true }).notNull().defaultNow(),
});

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
    /** Linked worker account (null = a plain record the salon manages itself). */
    workerId: uuid('worker_id').references(() => workers.id, { onDelete: 'set null' }),
    /** Optional override of the salon cancellation notice. */
    minCancellationHours: integer('min_cancellation_hours'),
    /** Optional maximum number of days clients can book this professional ahead. */
    bookingAdvanceDays: integer('booking_advance_days'),
    /** Optional daily booking limit for the same customer with this professional. */
    maxCustomerBookingsPerDay: integer('max_customer_bookings_per_day'),
    notifyNewBooking: boolean('notify_new_booking').notNull().default(true),
    notifyCancellation: boolean('notify_cancellation').notNull().default(true),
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

/** End clients — each has an account (booking requires login). */
export const customers = pgTable('customers', {
  id: uuid('id').primaryKey().defaultRandom(),
  authUserId: uuid('auth_user_id').notNull().unique(),
  name: text('name'),
  email: text('email'),
  phone: text('phone'),
  /** When the client accepted the terms & privacy policy (set at signup). */
  acceptedTermsAt: timestamp('accepted_terms_at', { withTimezone: true }),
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
    /** Language the customer used while booking; drives notification copy. */
    customerLang: text('customer_lang').notNull().default('es'),
    /** Set when the 24h reminder has been sent (idempotency guard). */
    reminderSentAt: timestamp('reminder_sent_at', { withTimezone: true }),
    /** Persistent reminder state: pending, sending, sent, failed, skipped or cancelled. */
    reminderStatus: text('reminder_status').notNull().default('pending'),
    reminderAttempts: integer('reminder_attempts').notNull().default(0),
    reminderNextAttemptAt: timestamp('reminder_next_attempt_at', { withTimezone: true }),
    reminderClaimedAt: timestamp('reminder_claimed_at', { withTimezone: true }),
    reminderLastError: text('reminder_last_error'),
    /** Optional account link; guests keep it null. Claimed via cancelToken. */
    customerId: uuid('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    status: bookingStatus('status').notNull().default('confirmed'),
    cancellationReason: text('cancellation_reason'),
    cancelledBy: cancellationActor('cancelled_by'),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    cancelToken: text('cancel_token').notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('bookings_salon_starts_idx').on(t.salonId, t.startsAt),
    index('bookings_stylist_starts_idx').on(t.stylistId, t.startsAt),
    index('bookings_customer_starts_idx').on(t.customerId, t.startsAt),
    index('bookings_reminder_due_idx').on(t.reminderStatus, t.startsAt, t.reminderNextAttemptAt),
  ],
);

/** Customer intent for a fully booked day. A released slot notifies compatible entries. */
export const waitlistEntries = pgTable(
  'waitlist_entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    serviceId: uuid('service_id')
      .notNull()
      .references(() => services.id, { onDelete: 'cascade' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    preferredStylistId: uuid('preferred_stylist_id').references(() => stylists.id, {
      onDelete: 'set null',
    }),
    date: date('date').notNull(),
    customerLang: text('customer_lang').notNull().default('es'),
    status: waitlistStatus('status').notNull().default('active'),
    notifiedAt: timestamp('notified_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('waitlist_salon_date_status_idx').on(t.salonId, t.date, t.status, t.createdAt),
    index('waitlist_customer_status_idx').on(t.customerId, t.status, t.date),
  ],
);

export type Salon = typeof salons.$inferSelect;
export type Customer = typeof customers.$inferSelect;
export type DiscountCode = typeof discountCodes.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type Stylist = typeof stylists.$inferSelect;
export type Service = typeof services.$inferSelect;
export type OpeningHour = typeof openingHours.$inferSelect;
export type Booking = typeof bookings.$inferSelect;
export type WaitlistEntry = typeof waitlistEntries.$inferSelect;
