import {
  boolean,
  date,
  index,
  integer,
  jsonb,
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

export const bookingStatus = pgEnum('booking_status', [
  'confirmed',
  'cancelled',
  'no_show',
  'completed',
]);
export const cancellationActor = pgEnum('cancellation_actor', ['customer', 'salon', 'system']);
export const bookingSource = pgEnum('booking_source', ['online', 'phone', 'walk_in', 'admin']);
export const bookingConfirmationStatus = pgEnum('booking_confirmation_status', [
  'not_required',
  'pending',
  'confirmed',
  'expired',
]);
export const serviceKind = pgEnum('service_kind', ['standard', 'combo']);
export const serviceOptionKind = pgEnum('service_option_kind', ['variant', 'extra']);
export const bookingItemKind = pgEnum('booking_item_kind', [
  'base',
  'variant',
  'extra',
  'combo_component',
]);
export const salonClientSource = pgEnum('salon_client_source', [
  'online',
  'phone',
  'walk_in',
  'manual',
  'import',
]);
export const sanctionAction = pgEnum('sanction_action', ['warning', 'blocked', 'unblocked']);
export const loyaltyMetric = pgEnum('loyalty_metric', ['visits', 'spend', 'service_visits']);
export const clientOfferKind = pgEnum('client_offer_kind', ['pack', 'membership', 'gift_card']);
export const entitlementStatus = pgEnum('entitlement_status', [
  'active',
  'used',
  'expired',
  'cancelled',
]);
export const promotionKind = pgEnum('promotion_kind', ['low_demand', 'last_minute', 'manual']);
export const teamRole = pgEnum('team_role', ['worker', 'manager', 'receptionist']);
export const leaveStatus = pgEnum('leave_status', ['pending', 'approved', 'rejected', 'cancelled']);
export const inventoryMovementKind = pgEnum('inventory_movement_kind', [
  'purchase',
  'sale',
  'service_usage',
  'adjustment',
  'return',
]);
export const saleStatus = pgEnum('sale_status', [
  'draft',
  'paid',
  'partial',
  'refunded',
  'cancelled',
]);
export const cashSessionStatus = pgEnum('cash_session_status', ['open', 'closed']);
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
export const paymentStatus = pgEnum('payment_status', [
  'pending',
  'paid',
  'failed',
  'partially_refunded',
  'refunded',
]);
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
  slotGranularityMinutes: integer('slot_granularity_minutes').notNull().default(5),
  // ── Billing ─────────────────────────────────────────────────────────────────
  subscriptionStatus: subscriptionStatus('subscription_status').notNull().default('none'),
  /** Explicit moderation suspension, independent of billing or the Free plan. */
  accessSuspended: boolean('access_suspended').notNull().default(false),
  /** Professional selected for Free; tenant ownership is validated by the API. */
  freeStylistId: uuid('free_stylist_id'),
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
  /** Automatic birthday campaign sent by Push to linked customer accounts. */
  birthdayCampaignEnabled: boolean('birthday_campaign_enabled').notNull().default(false),
  birthdayCampaignMessage: text('birthday_campaign_message'),
  /** Client-to-client referrals are optional and rewards are defined by the salon. */
  clientReferralEnabled: boolean('client_referral_enabled').notNull().default(false),
  clientReferralReward: text('client_referral_reward'),
  clientReferralWelcomeReward: text('client_referral_welcome_reward'),
  /** Automatic CRM segment thresholds. */
  vipVisitThreshold: integer('vip_visit_threshold').notNull().default(8),
  vipSpendThresholdCents: integer('vip_spend_threshold_cents').notNull().default(30000),
  inactiveAfterDays: integer('inactive_after_days').notNull().default(90),
  /** Strategy used when a client has no preferred professional. */
  assignmentStrategy: text('assignment_strategy').notNull().default('balanced'),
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
  /** Confirmation rules are risk-aware and never require an in-app payment. */
  newClientRequiresConfirmation: boolean('new_client_requires_confirmation')
    .notNull()
    .default(true),
  regularClientRequiresConfirmation: boolean('regular_client_requires_confirmation')
    .notNull()
    .default(false),
  riskClientRequiresConfirmation: boolean('risk_client_requires_confirmation')
    .notNull()
    .default(true),
  confirmationWindowHours: integer('confirmation_window_hours').notNull().default(12),
  autoReleaseUnconfirmed: boolean('auto_release_unconfirmed').notNull().default(true),
  /** Random code for the worker invitation link (regeneratable, null = none). */
  workerInviteCode: text('worker_invite_code'),
  /** When the owner accepted the terms & privacy policy (set at signup). */
  acceptedTermsAt: timestamp('accepted_terms_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Successful subscription discount uses, limited to once per auth account and code. */
export const discountCodeRedemptions = pgTable(
  'discount_code_redemptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    discountCodeId: uuid('discount_code_id')
      .notNull()
      .references(() => discountCodes.id, { onDelete: 'cascade' }),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    authUserId: uuid('auth_user_id').notNull(),
    redeemedAt: timestamp('redeemed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('discount_code_redemptions_code_user_unique').on(t.discountCodeId, t.authUserId),
    index('discount_code_redemptions_salon_idx').on(t.salonId),
  ],
);
export type DiscountCodeRedemption = typeof discountCodeRedemptions.$inferSelect;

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
    refundedAmountCents: integer('refunded_amount_cents').notNull().default(0),
    currency: text('currency').notNull().default('EUR'),
    status: paymentStatus('status').notNull().default('pending'),
    kind: paymentKind('kind').notNull(),
    /** Provider-specific status/response code. */
    responseCode: text('response_code'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    refundedAt: timestamp('refunded_at', { withTimezone: true }),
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
    role: teamRole('role').notNull().default('worker'),
    /** Permission overrides; role defaults are applied by the API. */
    permissions: jsonb('permissions')
      .$type<{
        agenda?: boolean;
        clients?: boolean;
        stats?: boolean;
        operations?: boolean;
      }>()
      .notNull()
      .default({}),
    commissionBps: integer('commission_bps').notNull().default(0),
    productCommissionBps: integer('product_commission_bps').notNull().default(0),
    monthlyTargetCents: integer('monthly_target_cents'),
    allowWalkIns: boolean('allow_walk_ins').notNull().default(true),
    employmentStartedAt: date('employment_started_at'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('stylists_salon_idx').on(t.salonId),
    uniqueIndex('stylists_salon_worker_idx').on(t.salonId, t.workerId),
  ],
);

export const services = pgTable(
  'services',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    category: text('category'),
    imageUrl: text('image_url'),
    kind: serviceKind('kind').notNull().default('standard'),
    durationMinutes: integer('duration_minutes').notNull(),
    priceCents: integer('price_cents').notNull(),
    minCancellationHours: integer('min_cancellation_hours'),
    intakePrompt: text('intake_prompt'),
    rebookIntervalWeeks: integer('rebook_interval_weeks'),
    isActive: boolean('is_active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('services_salon_idx').on(t.salonId)],
);

/** Bookable variants replace the base duration/price; extras add to them. */
export const serviceOptions = pgTable(
  'service_options',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    serviceId: uuid('service_id')
      .notNull()
      .references(() => services.id, { onDelete: 'cascade' }),
    kind: serviceOptionKind('kind').notNull(),
    name: text('name').notNull(),
    durationMinutes: integer('duration_minutes').notNull(),
    priceCents: integer('price_cents').notNull(),
    isDefault: boolean('is_default').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('service_options_service_kind_idx').on(t.serviceId, t.kind, t.sortOrder)],
);

/** Ordered components of a combo. Components must be standard services from the same salon. */
export const serviceComboItems = pgTable(
  'service_combo_items',
  {
    comboServiceId: uuid('combo_service_id')
      .notNull()
      .references(() => services.id, { onDelete: 'cascade' }),
    componentServiceId: uuid('component_service_id')
      .notNull()
      .references(() => services.id, { onDelete: 'cascade' }),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.comboServiceId, t.componentServiceId] }),
    index('service_combo_component_idx').on(t.componentServiceId),
  ],
);

/** Time-bound service discounts recorded by Korttes; payment still happens outside the app. */
export const promotions = pgTable(
  'promotions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    serviceId: uuid('service_id').references(() => services.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    kind: promotionKind('kind').notNull(),
    discountPercent: integer('discount_percent'),
    discountCents: integer('discount_cents'),
    daysOfWeek: jsonb('days_of_week').$type<number[]>().notNull().default([]),
    startsAtTime: time('starts_at_time'),
    endsAtTime: time('ends_at_time'),
    startsOn: date('starts_on'),
    endsOn: date('ends_on'),
    /** For last-minute offers: only apply inside this many hours before the appointment. */
    maxLeadHours: integer('max_lead_hours'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('promotions_salon_active_idx').on(t.salonId, t.isActive, t.startsOn, t.endsOn),
    index('promotions_service_idx').on(t.serviceId),
  ],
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

/** Salon-owned CRM identity. It may link to a Korttes account, but walk-ins do not need one. */
export const salonClients = pgTable(
  'salon_clients',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    customerId: uuid('customer_id').references(() => customers.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    email: text('email'),
    phone: text('phone'),
    birthday: date('birthday'),
    preferences: text('preferences'),
    allergies: text('allergies'),
    styleNotes: text('style_notes'),
    internalNotes: text('internal_notes').notNull().default(''),
    source: salonClientSource('source').notNull().default('online'),
    referralCode: text('referral_code').notNull().unique(),
    referredByCode: text('referred_by_code'),
    marketingConsent: boolean('marketing_consent').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('salon_clients_salon_customer_idx').on(t.salonId, t.customerId),
    index('salon_clients_customer_idx').on(t.customerId),
    index('salon_clients_salon_name_idx').on(t.salonId, t.name),
    index('salon_clients_salon_phone_idx').on(t.salonId, t.phone),
    index('salon_clients_birthday_idx').on(t.salonId, t.birthday),
  ],
);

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
    salonClientId: uuid('salon_client_id').references(() => salonClients.id, {
      onDelete: 'set null',
    }),
    customerName: text('customer_name').notNull(),
    customerPhone: text('customer_phone'),
    customerEmail: text('customer_email'),
    /** Snapshots keep historical totals correct after a service changes. */
    serviceNameSnapshot: text('service_name_snapshot').notNull().default(''),
    durationMinutesSnapshot: integer('duration_minutes_snapshot').notNull().default(0),
    priceCentsSnapshot: integer('price_cents_snapshot').notNull().default(0),
    source: bookingSource('source').notNull().default('online'),
    intakeResponse: text('intake_response'),
    promotionId: uuid('promotion_id').references(() => promotions.id, { onDelete: 'set null' }),
    waitlistEntryId: uuid('waitlist_entry_id'),
    /** Links a refilled cancellation to the booking whose revenue it recovered. */
    recoveredFromBookingId: uuid('recovered_from_booking_id'),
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
    completedAt: timestamp('completed_at', { withTimezone: true }),
    confirmationStatus: bookingConfirmationStatus('confirmation_status')
      .notNull()
      .default('not_required'),
    confirmationDueAt: timestamp('confirmation_due_at', { withTimezone: true }),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    /** Operational payment record only; Korttes does not process this money. */
    paymentState: text('payment_state').notNull().default('unpaid'),
    paymentMethod: text('payment_method'),
    amountPaidCents: integer('amount_paid_cents').notNull().default(0),
    refundedCents: integer('refunded_cents').notNull().default(0),
    tipCents: integer('tip_cents').notNull().default(0),
    invoiceNumber: text('invoice_number'),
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
    index('bookings_salon_client_starts_idx').on(t.salonClientId, t.startsAt),
    index('bookings_confirmation_due_idx').on(t.confirmationStatus, t.confirmationDueAt),
    index('bookings_recovered_from_idx').on(t.recoveredFromBookingId),
    index('bookings_promotion_idx').on(t.promotionId),
    index('bookings_reminder_due_idx').on(t.reminderStatus, t.startsAt, t.reminderNextAttemptAt),
  ],
);

/** Immutable line-item snapshots for variants, extras and combo components. */
export const bookingItems = pgTable(
  'booking_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    serviceId: uuid('service_id').references(() => services.id, { onDelete: 'set null' }),
    serviceOptionId: uuid('service_option_id').references(() => serviceOptions.id, {
      onDelete: 'set null',
    }),
    kind: bookingItemKind('kind').notNull(),
    name: text('name').notNull(),
    durationMinutes: integer('duration_minutes').notNull(),
    priceCents: integer('price_cents').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [
    index('booking_items_booking_idx').on(t.bookingId, t.sortOrder),
    index('booking_items_service_idx').on(t.serviceId),
    index('booking_items_option_idx').on(t.serviceOptionId),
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
    optionIds: jsonb('option_ids').$type<string[]>().notNull().default([]),
    /** First and last acceptable day (inclusive). `date` is the first day for compatibility. */
    date: date('date').notNull(),
    dateTo: date('date_to').notNull(),
    timeFrom: time('time_from'),
    timeTo: time('time_to'),
    priorityScore: integer('priority_score').notNull().default(0),
    customerLang: text('customer_lang').notNull().default('es'),
    status: waitlistStatus('status').notNull().default('active'),
    notifiedAt: timestamp('notified_at', { withTimezone: true }),
    offeredStartsAt: timestamp('offered_starts_at', { withTimezone: true }),
    offeredStylistId: uuid('offered_stylist_id').references(() => stylists.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('waitlist_salon_date_status_idx').on(
      t.salonId,
      t.status,
      t.date,
      t.dateTo,
      t.priorityScore,
      t.createdAt,
    ),
    index('waitlist_customer_status_idx').on(t.customerId, t.status, t.date),
    index('waitlist_preferred_stylist_idx').on(t.preferredStylistId),
    index('waitlist_offered_stylist_idx').on(t.offeredStylistId),
  ],
);

/** Ten-minute claim created when a wait-list customer accepts an available slot. */
export const slotHolds = pgTable(
  'slot_holds',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    token: text('token').notNull().unique(),
    waitlistEntryId: uuid('waitlist_entry_id')
      .notNull()
      .unique()
      .references(() => waitlistEntries.id, { onDelete: 'cascade' }),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    serviceId: uuid('service_id')
      .notNull()
      .references(() => services.id, { onDelete: 'cascade' }),
    stylistId: uuid('stylist_id')
      .notNull()
      .references(() => stylists.id, { onDelete: 'cascade' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'cascade' }),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('slot_holds_stylist_starts_idx').on(t.stylistId, t.startsAt, t.expiresAt),
    index('slot_holds_salon_expiry_idx').on(t.salonId, t.expiresAt),
    index('slot_holds_service_idx').on(t.serviceId),
    index('slot_holds_customer_idx').on(t.customerId),
    index('slot_holds_expiry_idx').on(t.expiresAt),
  ],
);

/** Append-only sanction history for transparent warnings, blocks and unblocks. */
export const clientSanctions = pgTable(
  'client_sanctions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    salonClientId: uuid('salon_client_id')
      .notNull()
      .references(() => salonClients.id, { onDelete: 'cascade' }),
    bookingId: uuid('booking_id').references(() => bookings.id, { onDelete: 'set null' }),
    action: sanctionAction('action').notNull(),
    reason: text('reason'),
    actor: text('actor').notNull().default('system'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('client_sanctions_client_created_idx').on(t.salonClientId, t.createdAt),
    index('client_sanctions_salon_created_idx').on(t.salonId, t.createdAt),
    index('client_sanctions_booking_idx').on(t.bookingId),
  ],
);

/** A salon may run multiple loyalty rules at the same time. */
export const loyaltyPrograms = pgTable(
  'loyalty_programs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    serviceId: uuid('service_id').references(() => services.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    metric: loyaltyMetric('metric').notNull(),
    /** Visit count for visit metrics; cents for spend. */
    threshold: integer('threshold').notNull(),
    reward: text('reward').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('loyalty_programs_salon_active_idx').on(t.salonId, t.isActive),
    index('loyalty_programs_service_idx').on(t.serviceId),
  ],
);

export const loyaltyProgramRedemptions = pgTable(
  'loyalty_program_redemptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    programId: uuid('program_id')
      .notNull()
      .references(() => loyaltyPrograms.id, { onDelete: 'cascade' }),
    salonClientId: uuid('salon_client_id')
      .notNull()
      .references(() => salonClients.id, { onDelete: 'cascade' }),
    redeemedAt: timestamp('redeemed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('loyalty_program_redemptions_client_idx').on(t.salonClientId, t.programId),
    index('loyalty_program_redemptions_program_idx').on(t.programId, t.redeemedAt),
  ],
);

/** Client-to-client referral inside one salon. Rewards are descriptive, never cash transfers. */
export const clientReferrals = pgTable(
  'client_referrals',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    referrerSalonClientId: uuid('referrer_salon_client_id')
      .notNull()
      .references(() => salonClients.id, { onDelete: 'cascade' }),
    referredSalonClientId: uuid('referred_salon_client_id')
      .notNull()
      .unique()
      .references(() => salonClients.id, { onDelete: 'cascade' }),
    referrerReward: text('referrer_reward'),
    referredReward: text('referred_reward'),
    rewardedAt: timestamp('rewarded_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('client_referrals_salon_idx').on(t.salonId, t.createdAt),
    index('client_referrals_referrer_idx').on(t.referrerSalonClientId, t.createdAt),
  ],
);

/** Packs, memberships and gift cards sold externally and tracked in Korttes. */
export const clientOffers = pgTable(
  'client_offers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    serviceId: uuid('service_id').references(() => services.id, { onDelete: 'set null' }),
    kind: clientOfferKind('kind').notNull(),
    name: text('name').notNull(),
    description: text('description'),
    priceCents: integer('price_cents').notNull().default(0),
    includedUnits: integer('included_units'),
    balanceCents: integer('balance_cents'),
    validityDays: integer('validity_days'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('client_offers_salon_kind_idx').on(t.salonId, t.kind, t.isActive),
    index('client_offers_service_idx').on(t.serviceId),
  ],
);

export const clientEntitlements = pgTable(
  'client_entitlements',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    offerId: uuid('offer_id')
      .notNull()
      .references(() => clientOffers.id, { onDelete: 'cascade' }),
    salonClientId: uuid('salon_client_id')
      .notNull()
      .references(() => salonClients.id, { onDelete: 'cascade' }),
    status: entitlementStatus('status').notNull().default('active'),
    unitsRemaining: integer('units_remaining'),
    balanceCents: integer('balance_cents'),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull().defaultNow(),
    endsAt: timestamp('ends_at', { withTimezone: true }),
    paymentMethod: text('payment_method'),
    amountPaidCents: integer('amount_paid_cents').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('client_entitlements_client_status_idx').on(t.salonClientId, t.status, t.endsAt),
    index('client_entitlements_offer_idx').on(t.offerId),
  ],
);

export const entitlementUsages = pgTable(
  'entitlement_usages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    entitlementId: uuid('entitlement_id')
      .notNull()
      .references(() => clientEntitlements.id, { onDelete: 'cascade' }),
    bookingId: uuid('booking_id').references(() => bookings.id, { onDelete: 'set null' }),
    units: integer('units').notNull().default(0),
    amountCents: integer('amount_cents').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('entitlement_usages_entitlement_idx').on(t.entitlementId, t.createdAt),
    index('entitlement_usages_booking_idx').on(t.bookingId),
  ],
);

/** Idempotency ledger for birthday and reactivation Push campaigns. */
export const campaignDeliveries = pgTable(
  'campaign_deliveries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    salonClientId: uuid('salon_client_id')
      .notNull()
      .references(() => salonClients.id, { onDelete: 'cascade' }),
    campaignType: text('campaign_type').notNull(),
    campaignKey: text('campaign_key').notNull(),
    status: text('status').notNull().default('sent'),
    error: text('error'),
    deliveredAt: timestamp('delivered_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('campaign_deliveries_idempotency_idx').on(
      t.salonClientId,
      t.campaignType,
      t.campaignKey,
    ),
    index('campaign_deliveries_salon_created_idx').on(t.salonId, t.deliveredAt),
  ],
);

/** Worker-requested leave. Approved ranges are excluded from public availability. */
export const teamLeaveRequests = pgTable(
  'team_leave_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    stylistId: uuid('stylist_id')
      .notNull()
      .references(() => stylists.id, { onDelete: 'cascade' }),
    startsOn: date('starts_on').notNull(),
    endsOn: date('ends_on').notNull(),
    reason: text('reason'),
    status: leaveStatus('status').notNull().default('pending'),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('team_leave_salon_status_dates_idx').on(t.salonId, t.status, t.startsOn, t.endsOn),
    index('team_leave_stylist_dates_idx').on(t.stylistId, t.startsOn, t.endsOn),
  ],
);

/** Optional worker clock-in/out; it never affects authentication or payroll. */
export const teamTimeEntries = pgTable(
  'team_time_entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    stylistId: uuid('stylist_id')
      .notNull()
      .references(() => stylists.id, { onDelete: 'cascade' }),
    clockedInAt: timestamp('clocked_in_at', { withTimezone: true }).notNull().defaultNow(),
    clockedOutAt: timestamp('clocked_out_at', { withTimezone: true }),
    note: text('note'),
  },
  (t) => [
    index('team_time_entries_stylist_clock_idx').on(t.stylistId, t.clockedInAt),
    index('team_time_entries_salon_clock_idx').on(t.salonId, t.clockedInAt),
  ],
);

/** Products are stock records only; sales are recorded but never charged by Korttes. */
export const products = pgTable(
  'products',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    sku: text('sku'),
    priceCents: integer('price_cents').notNull().default(0),
    costCents: integer('cost_cents').notNull().default(0),
    stockQuantity: integer('stock_quantity').notNull().default(0),
    lowStockThreshold: integer('low_stock_threshold').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('products_salon_active_idx').on(t.salonId, t.isActive),
    uniqueIndex('products_salon_sku_idx').on(t.salonId, t.sku),
  ],
);

/** Product quantity consumed when one service is completed. */
export const serviceProductUsage = pgTable(
  'service_product_usage',
  {
    serviceId: uuid('service_id')
      .notNull()
      .references(() => services.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    quantity: integer('quantity').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.serviceId, t.productId] }),
    index('service_product_usage_product_idx').on(t.productId),
  ],
);

export const inventoryMovements = pgTable(
  'inventory_movements',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    bookingId: uuid('booking_id').references(() => bookings.id, { onDelete: 'set null' }),
    kind: inventoryMovementKind('kind').notNull(),
    quantityDelta: integer('quantity_delta').notNull(),
    note: text('note'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('inventory_movements_product_created_idx').on(t.productId, t.createdAt),
    index('inventory_movements_salon_created_idx').on(t.salonId, t.createdAt),
    index('inventory_movements_booking_idx').on(t.bookingId),
  ],
);

export const sales = pgTable(
  'sales',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    salonClientId: uuid('salon_client_id').references(() => salonClients.id, {
      onDelete: 'set null',
    }),
    bookingId: uuid('booking_id')
      .unique()
      .references(() => bookings.id, { onDelete: 'set null' }),
    stylistId: uuid('stylist_id').references(() => stylists.id, { onDelete: 'set null' }),
    saleNumber: text('sale_number').notNull().unique(),
    invoiceNumber: text('invoice_number'),
    status: saleStatus('status').notNull().default('draft'),
    paymentMethod: text('payment_method'),
    subtotalCents: integer('subtotal_cents').notNull().default(0),
    discountCents: integer('discount_cents').notNull().default(0),
    taxCents: integer('tax_cents').notNull().default(0),
    tipCents: integer('tip_cents').notNull().default(0),
    totalCents: integer('total_cents').notNull().default(0),
    refundedCents: integer('refunded_cents').notNull().default(0),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('sales_salon_created_idx').on(t.salonId, t.createdAt),
    index('sales_client_created_idx').on(t.salonClientId, t.createdAt),
    index('sales_stylist_created_idx').on(t.stylistId, t.createdAt),
    uniqueIndex('sales_salon_invoice_idx').on(t.salonId, t.invoiceNumber),
  ],
);

export const saleItems = pgTable(
  'sale_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    saleId: uuid('sale_id')
      .notNull()
      .references(() => sales.id, { onDelete: 'cascade' }),
    serviceId: uuid('service_id').references(() => services.id, { onDelete: 'set null' }),
    productId: uuid('product_id').references(() => products.id, { onDelete: 'set null' }),
    description: text('description').notNull(),
    quantity: integer('quantity').notNull().default(1),
    unitPriceCents: integer('unit_price_cents').notNull(),
    totalCents: integer('total_cents').notNull(),
  },
  (t) => [
    index('sale_items_sale_idx').on(t.saleId),
    index('sale_items_service_idx').on(t.serviceId),
    index('sale_items_product_idx').on(t.productId),
  ],
);

export const cashSessions = pgTable(
  'cash_sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    status: cashSessionStatus('status').notNull().default('open'),
    openingBalanceCents: integer('opening_balance_cents').notNull().default(0),
    expectedClosingCents: integer('expected_closing_cents'),
    actualClosingCents: integer('actual_closing_cents'),
    note: text('note'),
    openedAt: timestamp('opened_at', { withTimezone: true }).notNull().defaultNow(),
    closedAt: timestamp('closed_at', { withTimezone: true }),
  },
  (t) => [index('cash_sessions_salon_status_idx').on(t.salonId, t.status, t.openedAt)],
);

export const cashMovements = pgTable(
  'cash_movements',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    cashSessionId: uuid('cash_session_id')
      .notNull()
      .references(() => cashSessions.id, { onDelete: 'cascade' }),
    saleId: uuid('sale_id').references(() => sales.id, { onDelete: 'set null' }),
    amountCents: integer('amount_cents').notNull(),
    reason: text('reason').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('cash_movements_session_created_idx').on(t.cashSessionId, t.createdAt),
    index('cash_movements_sale_idx').on(t.saleId),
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
export type SalonClient = typeof salonClients.$inferSelect;
export type ServiceOption = typeof serviceOptions.$inferSelect;
export type BookingItem = typeof bookingItems.$inferSelect;
export type SlotHold = typeof slotHolds.$inferSelect;
export type Promotion = typeof promotions.$inferSelect;
export type LoyaltyProgram = typeof loyaltyPrograms.$inferSelect;
export type ClientOffer = typeof clientOffers.$inferSelect;
export type ClientEntitlement = typeof clientEntitlements.$inferSelect;
export type Product = typeof products.$inferSelect;
export type Sale = typeof sales.$inferSelect;
export type TeamLeaveRequest = typeof teamLeaveRequests.$inferSelect;
