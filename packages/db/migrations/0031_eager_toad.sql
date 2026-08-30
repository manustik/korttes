CREATE TYPE "public"."booking_confirmation_status" AS ENUM('not_required', 'pending', 'confirmed', 'expired');--> statement-breakpoint
CREATE TYPE "public"."booking_item_kind" AS ENUM('base', 'variant', 'extra', 'combo_component');--> statement-breakpoint
CREATE TYPE "public"."booking_source" AS ENUM('online', 'phone', 'walk_in', 'admin');--> statement-breakpoint
CREATE TYPE "public"."cash_session_status" AS ENUM('open', 'closed');--> statement-breakpoint
CREATE TYPE "public"."client_offer_kind" AS ENUM('pack', 'membership', 'gift_card');--> statement-breakpoint
CREATE TYPE "public"."entitlement_status" AS ENUM('active', 'used', 'expired', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."inventory_movement_kind" AS ENUM('purchase', 'sale', 'service_usage', 'adjustment', 'return');--> statement-breakpoint
CREATE TYPE "public"."leave_status" AS ENUM('pending', 'approved', 'rejected', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."loyalty_metric" AS ENUM('visits', 'spend', 'service_visits');--> statement-breakpoint
CREATE TYPE "public"."promotion_kind" AS ENUM('low_demand', 'last_minute', 'manual');--> statement-breakpoint
CREATE TYPE "public"."sale_status" AS ENUM('draft', 'paid', 'partial', 'refunded', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."salon_client_source" AS ENUM('online', 'phone', 'walk_in', 'manual', 'import');--> statement-breakpoint
CREATE TYPE "public"."sanction_action" AS ENUM('warning', 'blocked', 'unblocked');--> statement-breakpoint
CREATE TYPE "public"."service_kind" AS ENUM('standard', 'combo');--> statement-breakpoint
CREATE TYPE "public"."service_option_kind" AS ENUM('variant', 'extra');--> statement-breakpoint
CREATE TYPE "public"."team_role" AS ENUM('worker', 'manager', 'receptionist');--> statement-breakpoint
ALTER TYPE "public"."booking_status" ADD VALUE 'completed';--> statement-breakpoint
CREATE TABLE "booking_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"service_id" uuid,
	"service_option_id" uuid,
	"kind" "booking_item_kind" NOT NULL,
	"name" text NOT NULL,
	"duration_minutes" integer NOT NULL,
	"price_cents" integer NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "campaign_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"salon_id" uuid NOT NULL,
	"salon_client_id" uuid NOT NULL,
	"campaign_type" text NOT NULL,
	"campaign_key" text NOT NULL,
	"status" text DEFAULT 'sent' NOT NULL,
	"error" text,
	"delivered_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cash_movements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cash_session_id" uuid NOT NULL,
	"sale_id" uuid,
	"amount_cents" integer NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cash_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"salon_id" uuid NOT NULL,
	"status" "cash_session_status" DEFAULT 'open' NOT NULL,
	"opening_balance_cents" integer DEFAULT 0 NOT NULL,
	"expected_closing_cents" integer,
	"actual_closing_cents" integer,
	"note" text,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "client_entitlements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"offer_id" uuid NOT NULL,
	"salon_client_id" uuid NOT NULL,
	"status" "entitlement_status" DEFAULT 'active' NOT NULL,
	"units_remaining" integer,
	"balance_cents" integer,
	"starts_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ends_at" timestamp with time zone,
	"payment_method" text,
	"amount_paid_cents" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "client_offers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"salon_id" uuid NOT NULL,
	"service_id" uuid,
	"kind" "client_offer_kind" NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"price_cents" integer DEFAULT 0 NOT NULL,
	"included_units" integer,
	"balance_cents" integer,
	"validity_days" integer,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "client_referrals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"salon_id" uuid NOT NULL,
	"referrer_salon_client_id" uuid NOT NULL,
	"referred_salon_client_id" uuid NOT NULL,
	"referrer_reward" text,
	"referred_reward" text,
	"rewarded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "client_referrals_referred_salon_client_id_unique" UNIQUE("referred_salon_client_id")
);
--> statement-breakpoint
CREATE TABLE "client_sanctions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"salon_id" uuid NOT NULL,
	"salon_client_id" uuid NOT NULL,
	"booking_id" uuid,
	"action" "sanction_action" NOT NULL,
	"reason" text,
	"actor" text DEFAULT 'system' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "entitlement_usages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entitlement_id" uuid NOT NULL,
	"booking_id" uuid,
	"units" integer DEFAULT 0 NOT NULL,
	"amount_cents" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "inventory_movements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"salon_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"booking_id" uuid,
	"kind" "inventory_movement_kind" NOT NULL,
	"quantity_delta" integer NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "loyalty_program_redemptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"program_id" uuid NOT NULL,
	"salon_client_id" uuid NOT NULL,
	"redeemed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "loyalty_programs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"salon_id" uuid NOT NULL,
	"service_id" uuid,
	"name" text NOT NULL,
	"metric" "loyalty_metric" NOT NULL,
	"threshold" integer NOT NULL,
	"reward" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"salon_id" uuid NOT NULL,
	"name" text NOT NULL,
	"sku" text,
	"price_cents" integer DEFAULT 0 NOT NULL,
	"cost_cents" integer DEFAULT 0 NOT NULL,
	"stock_quantity" integer DEFAULT 0 NOT NULL,
	"low_stock_threshold" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "promotions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"salon_id" uuid NOT NULL,
	"service_id" uuid,
	"name" text NOT NULL,
	"kind" "promotion_kind" NOT NULL,
	"discount_percent" integer,
	"discount_cents" integer,
	"days_of_week" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"starts_at_time" time,
	"ends_at_time" time,
	"starts_on" date,
	"ends_on" date,
	"max_lead_hours" integer,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sale_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sale_id" uuid NOT NULL,
	"service_id" uuid,
	"product_id" uuid,
	"description" text NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"unit_price_cents" integer NOT NULL,
	"total_cents" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sales" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"salon_id" uuid NOT NULL,
	"salon_client_id" uuid,
	"booking_id" uuid,
	"stylist_id" uuid,
	"sale_number" text NOT NULL,
	"invoice_number" text,
	"status" "sale_status" DEFAULT 'draft' NOT NULL,
	"payment_method" text,
	"subtotal_cents" integer DEFAULT 0 NOT NULL,
	"discount_cents" integer DEFAULT 0 NOT NULL,
	"tax_cents" integer DEFAULT 0 NOT NULL,
	"tip_cents" integer DEFAULT 0 NOT NULL,
	"total_cents" integer DEFAULT 0 NOT NULL,
	"refunded_cents" integer DEFAULT 0 NOT NULL,
	"paid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sales_booking_id_unique" UNIQUE("booking_id"),
	CONSTRAINT "sales_sale_number_unique" UNIQUE("sale_number"),
	CONSTRAINT "sales_invoice_number_unique" UNIQUE("invoice_number")
);
--> statement-breakpoint
CREATE TABLE "salon_clients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"salon_id" uuid NOT NULL,
	"customer_id" uuid,
	"name" text NOT NULL,
	"email" text,
	"phone" text,
	"birthday" date,
	"preferences" text,
	"allergies" text,
	"style_notes" text,
	"internal_notes" text DEFAULT '' NOT NULL,
	"source" "salon_client_source" DEFAULT 'online' NOT NULL,
	"referral_code" text NOT NULL,
	"referred_by_code" text,
	"marketing_consent" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "salon_clients_referral_code_unique" UNIQUE("referral_code")
);
--> statement-breakpoint
CREATE TABLE "service_combo_items" (
	"combo_service_id" uuid NOT NULL,
	"component_service_id" uuid NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "service_combo_items_combo_service_id_component_service_id_pk" PRIMARY KEY("combo_service_id","component_service_id")
);
--> statement-breakpoint
CREATE TABLE "service_options" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"service_id" uuid NOT NULL,
	"kind" "service_option_kind" NOT NULL,
	"name" text NOT NULL,
	"duration_minutes" integer NOT NULL,
	"price_cents" integer NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "service_product_usage" (
	"service_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	CONSTRAINT "service_product_usage_service_id_product_id_pk" PRIMARY KEY("service_id","product_id")
);
--> statement-breakpoint
CREATE TABLE "slot_holds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token" text NOT NULL,
	"waitlist_entry_id" uuid NOT NULL,
	"salon_id" uuid NOT NULL,
	"service_id" uuid NOT NULL,
	"stylist_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "slot_holds_token_unique" UNIQUE("token"),
	CONSTRAINT "slot_holds_waitlist_entry_id_unique" UNIQUE("waitlist_entry_id")
);
--> statement-breakpoint
CREATE TABLE "team_leave_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"salon_id" uuid NOT NULL,
	"stylist_id" uuid NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"reason" text,
	"status" "leave_status" DEFAULT 'pending' NOT NULL,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "team_time_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"salon_id" uuid NOT NULL,
	"stylist_id" uuid NOT NULL,
	"clocked_in_at" timestamp with time zone DEFAULT now() NOT NULL,
	"clocked_out_at" timestamp with time zone,
	"note" text
);
--> statement-breakpoint
DROP INDEX "waitlist_salon_date_status_idx";--> statement-breakpoint
ALTER TABLE "bookings" ALTER COLUMN "customer_phone" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "salon_client_id" uuid;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "service_name_snapshot" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "duration_minutes_snapshot" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "price_cents_snapshot" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "source" "booking_source" DEFAULT 'online' NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "intake_response" text;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "promotion_id" uuid;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "waitlist_entry_id" uuid;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "recovered_from_booking_id" uuid;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "completed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "confirmation_status" "booking_confirmation_status" DEFAULT 'not_required' NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "confirmation_due_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "confirmed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "payment_state" text DEFAULT 'unpaid' NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "payment_method" text;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "amount_paid_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "refunded_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "tip_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "invoice_number" text;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "birthday_campaign_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "birthday_campaign_message" text;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "client_referral_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "client_referral_reward" text;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "client_referral_welcome_reward" text;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "vip_visit_threshold" integer DEFAULT 8 NOT NULL;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "vip_spend_threshold_cents" integer DEFAULT 30000 NOT NULL;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "inactive_after_days" integer DEFAULT 90 NOT NULL;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "assignment_strategy" text DEFAULT 'balanced' NOT NULL;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "new_client_requires_confirmation" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "regular_client_requires_confirmation" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "risk_client_requires_confirmation" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "confirmation_window_hours" integer DEFAULT 12 NOT NULL;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "auto_release_unconfirmed" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "category" text;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "image_url" text;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "kind" "service_kind" DEFAULT 'standard' NOT NULL;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "min_cancellation_hours" integer;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "intake_prompt" text;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "rebook_interval_weeks" integer;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "stylists" ADD COLUMN "role" "team_role" DEFAULT 'worker' NOT NULL;--> statement-breakpoint
ALTER TABLE "stylists" ADD COLUMN "permissions" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "stylists" ADD COLUMN "commission_bps" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "stylists" ADD COLUMN "product_commission_bps" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "stylists" ADD COLUMN "monthly_target_cents" integer;--> statement-breakpoint
ALTER TABLE "stylists" ADD COLUMN "allow_walk_ins" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "stylists" ADD COLUMN "employment_started_at" date;--> statement-breakpoint
ALTER TABLE "waitlist_entries" ADD COLUMN "date_to" date;--> statement-breakpoint
ALTER TABLE "waitlist_entries" ADD COLUMN "time_from" time;--> statement-breakpoint
ALTER TABLE "waitlist_entries" ADD COLUMN "time_to" time;--> statement-breakpoint
ALTER TABLE "waitlist_entries" ADD COLUMN "priority_score" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "waitlist_entries" ADD COLUMN "offered_starts_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "waitlist_entries" ADD COLUMN "offered_stylist_id" uuid;--> statement-breakpoint
UPDATE "waitlist_entries" SET "date_to" = "date" WHERE "date_to" IS NULL;--> statement-breakpoint
ALTER TABLE "waitlist_entries" ALTER COLUMN "date_to" SET NOT NULL;--> statement-breakpoint

-- Preserve historical service details before mutable services can be edited.
UPDATE "bookings" AS b
SET
	"service_name_snapshot" = s."name",
	"duration_minutes_snapshot" = s."duration_minutes",
	"price_cents_snapshot" = s."price_cents"
FROM "services" AS s
WHERE b."service_id" = s."id";--> statement-breakpoint

-- Create the salon-owned CRM identity for every authenticated customer that
-- already booked. This keeps one global customer account isolated per salon.
INSERT INTO "salon_clients" (
	"salon_id",
	"customer_id",
	"name",
	"email",
	"phone",
	"source",
	"referral_code",
	"created_at",
	"updated_at"
)
SELECT DISTINCT ON (b."salon_id", b."customer_id")
	b."salon_id",
	b."customer_id",
	COALESCE(NULLIF(c."name", ''), NULLIF(b."customer_name", ''), 'Cliente'),
	COALESCE(NULLIF(c."email", ''), NULLIF(b."customer_email", '')),
	COALESCE(NULLIF(c."phone", ''), NULLIF(b."customer_phone", '')),
	'online'::"salon_client_source",
	'C' || UPPER(SUBSTRING(REPLACE(gen_random_uuid()::text, '-', '') FROM 1 FOR 10)),
	b."created_at",
	NOW()
FROM "bookings" AS b
INNER JOIN "customers" AS c ON c."id" = b."customer_id"
WHERE b."customer_id" IS NOT NULL
ORDER BY b."salon_id", b."customer_id", b."created_at" DESC;--> statement-breakpoint

-- Legacy guest bookings become local CRM contacts without creating auth users.
WITH guest_contacts AS (
	SELECT DISTINCT ON (
		b."salon_id",
		COALESCE(
			NULLIF(LOWER(BTRIM(b."customer_email")), ''),
			NULLIF(REGEXP_REPLACE(b."customer_phone", '[^0-9+]', '', 'g'), ''),
			LOWER(BTRIM(b."customer_name"))
		)
	)
		b."salon_id",
		COALESCE(
			NULLIF(LOWER(BTRIM(b."customer_email")), ''),
			NULLIF(REGEXP_REPLACE(b."customer_phone", '[^0-9+]', '', 'g'), ''),
			LOWER(BTRIM(b."customer_name"))
		) AS contact_key,
		COALESCE(NULLIF(b."customer_name", ''), 'Cliente') AS name,
		NULLIF(b."customer_email", '') AS email,
		NULLIF(b."customer_phone", '') AS phone,
		b."created_at"
	FROM "bookings" AS b
	WHERE b."customer_id" IS NULL
	ORDER BY
		b."salon_id",
		COALESCE(
			NULLIF(LOWER(BTRIM(b."customer_email")), ''),
			NULLIF(REGEXP_REPLACE(b."customer_phone", '[^0-9+]', '', 'g'), ''),
			LOWER(BTRIM(b."customer_name"))
		),
		b."created_at" DESC
)
INSERT INTO "salon_clients" (
	"salon_id",
	"name",
	"email",
	"phone",
	"source",
	"referral_code",
	"created_at",
	"updated_at"
)
SELECT
	"salon_id",
	"name",
	"email",
	"phone",
	'walk_in'::"salon_client_source",
	'C' || UPPER(SUBSTRING(REPLACE(gen_random_uuid()::text, '-', '') FROM 1 FOR 10)),
	"created_at",
	NOW()
FROM guest_contacts;--> statement-breakpoint

UPDATE "bookings" AS b
SET "salon_client_id" = sc."id"
FROM "salon_clients" AS sc
WHERE
	b."salon_id" = sc."salon_id"
	AND b."customer_id" IS NOT NULL
	AND sc."customer_id" = b."customer_id";--> statement-breakpoint

UPDATE "bookings" AS b
SET "salon_client_id" = sc."id"
FROM "salon_clients" AS sc
WHERE
	b."salon_id" = sc."salon_id"
	AND b."customer_id" IS NULL
	AND sc."customer_id" IS NULL
	AND COALESCE(
		NULLIF(LOWER(BTRIM(sc."email")), ''),
		NULLIF(REGEXP_REPLACE(sc."phone", '[^0-9+]', '', 'g'), ''),
		LOWER(BTRIM(sc."name"))
	) = COALESCE(
		NULLIF(LOWER(BTRIM(b."customer_email")), ''),
		NULLIF(REGEXP_REPLACE(b."customer_phone", '[^0-9+]', '', 'g'), ''),
		LOWER(BTRIM(b."customer_name"))
	);--> statement-breakpoint

INSERT INTO "booking_items" (
	"booking_id",
	"service_id",
	"kind",
	"name",
	"duration_minutes",
	"price_cents",
	"sort_order"
)
SELECT
	b."id",
	b."service_id",
	'base'::"booking_item_kind",
	b."service_name_snapshot",
	b."duration_minutes_snapshot",
	b."price_cents_snapshot",
	0
FROM "bookings" AS b;--> statement-breakpoint
ALTER TABLE "booking_items" ADD CONSTRAINT "booking_items_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_items" ADD CONSTRAINT "booking_items_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_items" ADD CONSTRAINT "booking_items_service_option_id_service_options_id_fk" FOREIGN KEY ("service_option_id") REFERENCES "public"."service_options"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_deliveries" ADD CONSTRAINT "campaign_deliveries_salon_id_salons_id_fk" FOREIGN KEY ("salon_id") REFERENCES "public"."salons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_deliveries" ADD CONSTRAINT "campaign_deliveries_salon_client_id_salon_clients_id_fk" FOREIGN KEY ("salon_client_id") REFERENCES "public"."salon_clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_movements" ADD CONSTRAINT "cash_movements_cash_session_id_cash_sessions_id_fk" FOREIGN KEY ("cash_session_id") REFERENCES "public"."cash_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_movements" ADD CONSTRAINT "cash_movements_sale_id_sales_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."sales"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_sessions" ADD CONSTRAINT "cash_sessions_salon_id_salons_id_fk" FOREIGN KEY ("salon_id") REFERENCES "public"."salons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_entitlements" ADD CONSTRAINT "client_entitlements_offer_id_client_offers_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."client_offers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_entitlements" ADD CONSTRAINT "client_entitlements_salon_client_id_salon_clients_id_fk" FOREIGN KEY ("salon_client_id") REFERENCES "public"."salon_clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_offers" ADD CONSTRAINT "client_offers_salon_id_salons_id_fk" FOREIGN KEY ("salon_id") REFERENCES "public"."salons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_offers" ADD CONSTRAINT "client_offers_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_referrals" ADD CONSTRAINT "client_referrals_salon_id_salons_id_fk" FOREIGN KEY ("salon_id") REFERENCES "public"."salons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_referrals" ADD CONSTRAINT "client_referrals_referrer_salon_client_id_salon_clients_id_fk" FOREIGN KEY ("referrer_salon_client_id") REFERENCES "public"."salon_clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_referrals" ADD CONSTRAINT "client_referrals_referred_salon_client_id_salon_clients_id_fk" FOREIGN KEY ("referred_salon_client_id") REFERENCES "public"."salon_clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_sanctions" ADD CONSTRAINT "client_sanctions_salon_id_salons_id_fk" FOREIGN KEY ("salon_id") REFERENCES "public"."salons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_sanctions" ADD CONSTRAINT "client_sanctions_salon_client_id_salon_clients_id_fk" FOREIGN KEY ("salon_client_id") REFERENCES "public"."salon_clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_sanctions" ADD CONSTRAINT "client_sanctions_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entitlement_usages" ADD CONSTRAINT "entitlement_usages_entitlement_id_client_entitlements_id_fk" FOREIGN KEY ("entitlement_id") REFERENCES "public"."client_entitlements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entitlement_usages" ADD CONSTRAINT "entitlement_usages_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_salon_id_salons_id_fk" FOREIGN KEY ("salon_id") REFERENCES "public"."salons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loyalty_program_redemptions" ADD CONSTRAINT "loyalty_program_redemptions_program_id_loyalty_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."loyalty_programs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loyalty_program_redemptions" ADD CONSTRAINT "loyalty_program_redemptions_salon_client_id_salon_clients_id_fk" FOREIGN KEY ("salon_client_id") REFERENCES "public"."salon_clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loyalty_programs" ADD CONSTRAINT "loyalty_programs_salon_id_salons_id_fk" FOREIGN KEY ("salon_id") REFERENCES "public"."salons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loyalty_programs" ADD CONSTRAINT "loyalty_programs_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_salon_id_salons_id_fk" FOREIGN KEY ("salon_id") REFERENCES "public"."salons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promotions" ADD CONSTRAINT "promotions_salon_id_salons_id_fk" FOREIGN KEY ("salon_id") REFERENCES "public"."salons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promotions" ADD CONSTRAINT "promotions_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_sale_id_sales_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."sales"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_salon_id_salons_id_fk" FOREIGN KEY ("salon_id") REFERENCES "public"."salons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_salon_client_id_salon_clients_id_fk" FOREIGN KEY ("salon_client_id") REFERENCES "public"."salon_clients"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_stylist_id_stylists_id_fk" FOREIGN KEY ("stylist_id") REFERENCES "public"."stylists"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salon_clients" ADD CONSTRAINT "salon_clients_salon_id_salons_id_fk" FOREIGN KEY ("salon_id") REFERENCES "public"."salons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salon_clients" ADD CONSTRAINT "salon_clients_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_combo_items" ADD CONSTRAINT "service_combo_items_combo_service_id_services_id_fk" FOREIGN KEY ("combo_service_id") REFERENCES "public"."services"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_combo_items" ADD CONSTRAINT "service_combo_items_component_service_id_services_id_fk" FOREIGN KEY ("component_service_id") REFERENCES "public"."services"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_options" ADD CONSTRAINT "service_options_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_product_usage" ADD CONSTRAINT "service_product_usage_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_product_usage" ADD CONSTRAINT "service_product_usage_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "slot_holds" ADD CONSTRAINT "slot_holds_waitlist_entry_id_waitlist_entries_id_fk" FOREIGN KEY ("waitlist_entry_id") REFERENCES "public"."waitlist_entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "slot_holds" ADD CONSTRAINT "slot_holds_salon_id_salons_id_fk" FOREIGN KEY ("salon_id") REFERENCES "public"."salons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "slot_holds" ADD CONSTRAINT "slot_holds_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "slot_holds" ADD CONSTRAINT "slot_holds_stylist_id_stylists_id_fk" FOREIGN KEY ("stylist_id") REFERENCES "public"."stylists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "slot_holds" ADD CONSTRAINT "slot_holds_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_leave_requests" ADD CONSTRAINT "team_leave_requests_salon_id_salons_id_fk" FOREIGN KEY ("salon_id") REFERENCES "public"."salons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_leave_requests" ADD CONSTRAINT "team_leave_requests_stylist_id_stylists_id_fk" FOREIGN KEY ("stylist_id") REFERENCES "public"."stylists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_time_entries" ADD CONSTRAINT "team_time_entries_salon_id_salons_id_fk" FOREIGN KEY ("salon_id") REFERENCES "public"."salons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_time_entries" ADD CONSTRAINT "team_time_entries_stylist_id_stylists_id_fk" FOREIGN KEY ("stylist_id") REFERENCES "public"."stylists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "booking_items_booking_idx" ON "booking_items" USING btree ("booking_id","sort_order");--> statement-breakpoint
CREATE INDEX "booking_items_service_idx" ON "booking_items" USING btree ("service_id");--> statement-breakpoint
CREATE INDEX "booking_items_option_idx" ON "booking_items" USING btree ("service_option_id");--> statement-breakpoint
CREATE UNIQUE INDEX "campaign_deliveries_idempotency_idx" ON "campaign_deliveries" USING btree ("salon_client_id","campaign_type","campaign_key");--> statement-breakpoint
CREATE INDEX "campaign_deliveries_salon_created_idx" ON "campaign_deliveries" USING btree ("salon_id","delivered_at");--> statement-breakpoint
CREATE INDEX "cash_movements_session_created_idx" ON "cash_movements" USING btree ("cash_session_id","created_at");--> statement-breakpoint
CREATE INDEX "cash_movements_sale_idx" ON "cash_movements" USING btree ("sale_id");--> statement-breakpoint
CREATE INDEX "cash_sessions_salon_status_idx" ON "cash_sessions" USING btree ("salon_id","status","opened_at");--> statement-breakpoint
CREATE INDEX "client_entitlements_client_status_idx" ON "client_entitlements" USING btree ("salon_client_id","status","ends_at");--> statement-breakpoint
CREATE INDEX "client_entitlements_offer_idx" ON "client_entitlements" USING btree ("offer_id");--> statement-breakpoint
CREATE INDEX "client_offers_salon_kind_idx" ON "client_offers" USING btree ("salon_id","kind","is_active");--> statement-breakpoint
CREATE INDEX "client_offers_service_idx" ON "client_offers" USING btree ("service_id");--> statement-breakpoint
CREATE INDEX "client_referrals_salon_idx" ON "client_referrals" USING btree ("salon_id","created_at");--> statement-breakpoint
CREATE INDEX "client_referrals_referrer_idx" ON "client_referrals" USING btree ("referrer_salon_client_id","created_at");--> statement-breakpoint
CREATE INDEX "client_sanctions_client_created_idx" ON "client_sanctions" USING btree ("salon_client_id","created_at");--> statement-breakpoint
CREATE INDEX "client_sanctions_salon_created_idx" ON "client_sanctions" USING btree ("salon_id","created_at");--> statement-breakpoint
CREATE INDEX "client_sanctions_booking_idx" ON "client_sanctions" USING btree ("booking_id");--> statement-breakpoint
CREATE INDEX "entitlement_usages_entitlement_idx" ON "entitlement_usages" USING btree ("entitlement_id","created_at");--> statement-breakpoint
CREATE INDEX "entitlement_usages_booking_idx" ON "entitlement_usages" USING btree ("booking_id");--> statement-breakpoint
CREATE INDEX "inventory_movements_product_created_idx" ON "inventory_movements" USING btree ("product_id","created_at");--> statement-breakpoint
CREATE INDEX "inventory_movements_salon_created_idx" ON "inventory_movements" USING btree ("salon_id","created_at");--> statement-breakpoint
CREATE INDEX "inventory_movements_booking_idx" ON "inventory_movements" USING btree ("booking_id");--> statement-breakpoint
CREATE INDEX "loyalty_program_redemptions_client_idx" ON "loyalty_program_redemptions" USING btree ("salon_client_id","program_id");--> statement-breakpoint
CREATE INDEX "loyalty_program_redemptions_program_idx" ON "loyalty_program_redemptions" USING btree ("program_id","redeemed_at");--> statement-breakpoint
CREATE INDEX "loyalty_programs_salon_active_idx" ON "loyalty_programs" USING btree ("salon_id","is_active");--> statement-breakpoint
CREATE INDEX "loyalty_programs_service_idx" ON "loyalty_programs" USING btree ("service_id");--> statement-breakpoint
CREATE INDEX "products_salon_active_idx" ON "products" USING btree ("salon_id","is_active");--> statement-breakpoint
CREATE UNIQUE INDEX "products_salon_sku_idx" ON "products" USING btree ("salon_id","sku");--> statement-breakpoint
CREATE INDEX "promotions_salon_active_idx" ON "promotions" USING btree ("salon_id","is_active","starts_on","ends_on");--> statement-breakpoint
CREATE INDEX "promotions_service_idx" ON "promotions" USING btree ("service_id");--> statement-breakpoint
CREATE INDEX "sale_items_sale_idx" ON "sale_items" USING btree ("sale_id");--> statement-breakpoint
CREATE INDEX "sale_items_service_idx" ON "sale_items" USING btree ("service_id");--> statement-breakpoint
CREATE INDEX "sale_items_product_idx" ON "sale_items" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "sales_salon_created_idx" ON "sales" USING btree ("salon_id","created_at");--> statement-breakpoint
CREATE INDEX "sales_client_created_idx" ON "sales" USING btree ("salon_client_id","created_at");--> statement-breakpoint
CREATE INDEX "sales_stylist_created_idx" ON "sales" USING btree ("stylist_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "salon_clients_salon_customer_idx" ON "salon_clients" USING btree ("salon_id","customer_id");--> statement-breakpoint
CREATE INDEX "salon_clients_customer_idx" ON "salon_clients" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "salon_clients_salon_name_idx" ON "salon_clients" USING btree ("salon_id","name");--> statement-breakpoint
CREATE INDEX "salon_clients_salon_phone_idx" ON "salon_clients" USING btree ("salon_id","phone");--> statement-breakpoint
CREATE INDEX "salon_clients_birthday_idx" ON "salon_clients" USING btree ("salon_id","birthday");--> statement-breakpoint
CREATE INDEX "service_combo_component_idx" ON "service_combo_items" USING btree ("component_service_id");--> statement-breakpoint
CREATE INDEX "service_options_service_kind_idx" ON "service_options" USING btree ("service_id","kind","sort_order");--> statement-breakpoint
CREATE INDEX "service_product_usage_product_idx" ON "service_product_usage" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "slot_holds_stylist_starts_idx" ON "slot_holds" USING btree ("stylist_id","starts_at","expires_at");--> statement-breakpoint
CREATE INDEX "slot_holds_salon_expiry_idx" ON "slot_holds" USING btree ("salon_id","expires_at");--> statement-breakpoint
CREATE INDEX "slot_holds_service_idx" ON "slot_holds" USING btree ("service_id");--> statement-breakpoint
CREATE INDEX "slot_holds_customer_idx" ON "slot_holds" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "slot_holds_expiry_idx" ON "slot_holds" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "team_leave_salon_status_dates_idx" ON "team_leave_requests" USING btree ("salon_id","status","starts_on","ends_on");--> statement-breakpoint
CREATE INDEX "team_leave_stylist_dates_idx" ON "team_leave_requests" USING btree ("stylist_id","starts_on","ends_on");--> statement-breakpoint
CREATE INDEX "team_time_entries_stylist_clock_idx" ON "team_time_entries" USING btree ("stylist_id","clocked_in_at");--> statement-breakpoint
CREATE INDEX "team_time_entries_salon_clock_idx" ON "team_time_entries" USING btree ("salon_id","clocked_in_at");--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_salon_client_id_salon_clients_id_fk" FOREIGN KEY ("salon_client_id") REFERENCES "public"."salon_clients"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_promotion_id_promotions_id_fk" FOREIGN KEY ("promotion_id") REFERENCES "public"."promotions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waitlist_entries" ADD CONSTRAINT "waitlist_entries_offered_stylist_id_stylists_id_fk" FOREIGN KEY ("offered_stylist_id") REFERENCES "public"."stylists"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bookings_salon_client_starts_idx" ON "bookings" USING btree ("salon_client_id","starts_at");--> statement-breakpoint
CREATE INDEX "bookings_confirmation_due_idx" ON "bookings" USING btree ("confirmation_status","confirmation_due_at");--> statement-breakpoint
CREATE INDEX "bookings_recovered_from_idx" ON "bookings" USING btree ("recovered_from_booking_id");--> statement-breakpoint
CREATE INDEX "bookings_promotion_idx" ON "bookings" USING btree ("promotion_id");--> statement-breakpoint
CREATE INDEX "waitlist_preferred_stylist_idx" ON "waitlist_entries" USING btree ("preferred_stylist_id");--> statement-breakpoint
CREATE INDEX "waitlist_offered_stylist_idx" ON "waitlist_entries" USING btree ("offered_stylist_id");--> statement-breakpoint
CREATE INDEX "waitlist_salon_date_status_idx" ON "waitlist_entries" USING btree ("salon_id","status","date","date_to","priority_score","created_at");--> statement-breakpoint

ALTER TABLE "bookings" ADD CONSTRAINT "bookings_waitlist_entry_id_waitlist_entries_id_fk"
	FOREIGN KEY ("waitlist_entry_id") REFERENCES "public"."waitlist_entries"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_recovered_from_booking_id_bookings_id_fk"
	FOREIGN KEY ("recovered_from_booking_id") REFERENCES "public"."bookings"("id") ON DELETE SET NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "bookings_waitlist_entry_unique_idx" ON "bookings" ("waitlist_entry_id")
	WHERE "waitlist_entry_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "service_options_default_variant_idx" ON "service_options" ("service_id")
	WHERE "kind" = 'variant' AND "is_default" = true AND "is_active" = true;--> statement-breakpoint
CREATE UNIQUE INDEX "cash_sessions_one_open_per_salon_idx" ON "cash_sessions" ("salon_id")
	WHERE "status" = 'open';--> statement-breakpoint
CREATE UNIQUE INDEX "team_time_entries_one_open_per_stylist_idx" ON "team_time_entries" ("stylist_id")
	WHERE "clocked_out_at" IS NULL;--> statement-breakpoint

ALTER TABLE "salons" ADD CONSTRAINT "salons_crm_thresholds_check" CHECK (
	"vip_visit_threshold" >= 1
	AND "vip_spend_threshold_cents" >= 0
	AND "inactive_after_days" BETWEEN 1 AND 3650
	AND "confirmation_window_hours" BETWEEN 1 AND 168
);--> statement-breakpoint
ALTER TABLE "salons" ADD CONSTRAINT "salons_assignment_strategy_check" CHECK (
	"assignment_strategy" IN ('balanced', 'round_robin', 'least_busy', 'manual')
);--> statement-breakpoint
ALTER TABLE "stylists" ADD CONSTRAINT "stylists_commissions_check" CHECK (
	"commission_bps" BETWEEN 0 AND 10000
	AND "product_commission_bps" BETWEEN 0 AND 10000
	AND ("monthly_target_cents" IS NULL OR "monthly_target_cents" >= 0)
);--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_duration_step_check" CHECK (
	"duration_minutes" BETWEEN 5 AND 480 AND MOD("duration_minutes", 5) = 0
);--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_extended_values_check" CHECK (
	"price_cents" >= 0
	AND ("min_cancellation_hours" IS NULL OR "min_cancellation_hours" BETWEEN 0 AND 168)
	AND ("rebook_interval_weeks" IS NULL OR "rebook_interval_weeks" BETWEEN 1 AND 104)
);--> statement-breakpoint
ALTER TABLE "service_options" ADD CONSTRAINT "service_options_values_check" CHECK (
	"price_cents" >= 0
	AND "duration_minutes" BETWEEN 0 AND 480
	AND MOD("duration_minutes", 5) = 0
	AND ("kind" <> 'variant' OR "duration_minutes" >= 5)
);--> statement-breakpoint
ALTER TABLE "service_combo_items" ADD CONSTRAINT "service_combo_items_no_self_check" CHECK (
	"combo_service_id" <> "component_service_id"
);--> statement-breakpoint
ALTER TABLE "promotions" ADD CONSTRAINT "promotions_discount_check" CHECK (
	(
		"discount_percent" BETWEEN 1 AND 100
		AND "discount_cents" IS NULL
	) OR (
		"discount_cents" > 0
		AND "discount_percent" IS NULL
	)
);--> statement-breakpoint
ALTER TABLE "promotions" ADD CONSTRAINT "promotions_range_check" CHECK (
	("starts_on" IS NULL OR "ends_on" IS NULL OR "ends_on" >= "starts_on")
	AND ("starts_at_time" IS NULL OR "ends_at_time" IS NULL OR "ends_at_time" > "starts_at_time")
	AND ("max_lead_hours" IS NULL OR "max_lead_hours" BETWEEN 1 AND 720)
	AND jsonb_typeof("days_of_week") = 'array'
);--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_time_and_amounts_check" CHECK (
	"ends_at" > "starts_at"
	AND "duration_minutes_snapshot" >= 0
	AND MOD("duration_minutes_snapshot", 5) = 0
	AND "price_cents_snapshot" >= 0
	AND "amount_paid_cents" >= 0
	AND "refunded_cents" >= 0
	AND "tip_cents" >= 0
);--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_payment_state_check" CHECK (
	"payment_state" IN ('unpaid', 'partial', 'paid', 'refunded')
	AND (
		"payment_method" IS NULL
		OR "payment_method" IN ('cash', 'card', 'transfer', 'bizum', 'other', 'pack', 'gift_card')
	)
);--> statement-breakpoint
ALTER TABLE "booking_items" ADD CONSTRAINT "booking_items_values_check" CHECK (
	"duration_minutes" >= 0
	AND MOD("duration_minutes", 5) = 0
	AND "price_cents" >= 0
);--> statement-breakpoint
ALTER TABLE "waitlist_entries" ADD CONSTRAINT "waitlist_entries_range_check" CHECK (
	"date_to" >= "date"
	AND (
		("time_from" IS NULL AND "time_to" IS NULL)
		OR ("time_from" IS NOT NULL AND "time_to" IS NOT NULL AND "time_to" > "time_from")
	)
);--> statement-breakpoint
ALTER TABLE "slot_holds" ADD CONSTRAINT "slot_holds_time_check" CHECK (
	"ends_at" > "starts_at" AND "expires_at" > "created_at"
);--> statement-breakpoint
ALTER TABLE "loyalty_programs" ADD CONSTRAINT "loyalty_programs_threshold_check" CHECK (
	"threshold" > 0
);--> statement-breakpoint
ALTER TABLE "client_offers" ADD CONSTRAINT "client_offers_values_check" CHECK (
	"price_cents" >= 0
	AND ("included_units" IS NULL OR "included_units" > 0)
	AND ("balance_cents" IS NULL OR "balance_cents" >= 0)
	AND ("validity_days" IS NULL OR "validity_days" BETWEEN 1 AND 3650)
);--> statement-breakpoint
ALTER TABLE "client_entitlements" ADD CONSTRAINT "client_entitlements_values_check" CHECK (
	("units_remaining" IS NULL OR "units_remaining" >= 0)
	AND ("balance_cents" IS NULL OR "balance_cents" >= 0)
	AND "amount_paid_cents" >= 0
	AND ("ends_at" IS NULL OR "ends_at" > "starts_at")
);--> statement-breakpoint
ALTER TABLE "entitlement_usages" ADD CONSTRAINT "entitlement_usages_values_check" CHECK (
	"units" >= 0 AND "amount_cents" >= 0 AND ("units" > 0 OR "amount_cents" > 0)
);--> statement-breakpoint
ALTER TABLE "team_leave_requests" ADD CONSTRAINT "team_leave_requests_range_check" CHECK (
	"ends_on" >= "starts_on"
);--> statement-breakpoint
ALTER TABLE "team_time_entries" ADD CONSTRAINT "team_time_entries_range_check" CHECK (
	"clocked_out_at" IS NULL OR "clocked_out_at" > "clocked_in_at"
);--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_values_check" CHECK (
	"price_cents" >= 0
	AND "cost_cents" >= 0
	AND "stock_quantity" >= 0
	AND "low_stock_threshold" >= 0
);--> statement-breakpoint
ALTER TABLE "service_product_usage" ADD CONSTRAINT "service_product_usage_quantity_check" CHECK (
	"quantity" > 0
);--> statement-breakpoint
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_values_check" CHECK (
	"quantity" > 0 AND "unit_price_cents" >= 0 AND "total_cents" >= 0
);--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_values_check" CHECK (
	"subtotal_cents" >= 0
	AND "discount_cents" >= 0
	AND "tax_cents" >= 0
	AND "tip_cents" >= 0
	AND "total_cents" >= 0
	AND "refunded_cents" BETWEEN 0 AND "total_cents"
	AND (
		"payment_method" IS NULL
		OR "payment_method" IN ('cash', 'card', 'transfer', 'bizum', 'other', 'pack', 'gift_card')
	)
);--> statement-breakpoint
ALTER TABLE "cash_sessions" ADD CONSTRAINT "cash_sessions_state_check" CHECK (
	("status" = 'open' AND "closed_at" IS NULL)
	OR ("status" = 'closed' AND "closed_at" IS NOT NULL)
);--> statement-breakpoint

-- The API uses a direct, server-only Postgres connection. RLS is enabled on
-- every public table as defense in depth; no browser role receives policies.
ALTER TABLE "booking_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "campaign_deliveries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "cash_movements" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "cash_sessions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "client_entitlements" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "client_offers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "client_referrals" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "client_sanctions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "entitlement_usages" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "inventory_movements" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "loyalty_program_redemptions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "loyalty_programs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "products" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "promotions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sale_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sales" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "salon_clients" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "service_combo_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "service_options" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "service_product_usage" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "slot_holds" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "team_leave_requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "team_time_entries" ENABLE ROW LEVEL SECURITY;
