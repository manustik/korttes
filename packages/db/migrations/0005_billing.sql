CREATE TYPE "public"."payment_kind" AS ENUM('initial', 'recurring');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('pending', 'paid', 'failed');--> statement-breakpoint
CREATE TYPE "public"."subscription_status" AS ENUM('none', 'active', 'past_due', 'canceled');--> statement-breakpoint
CREATE TABLE "payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"salon_id" uuid NOT NULL,
	"order" text NOT NULL,
	"amount_cents" integer NOT NULL,
	"currency" text DEFAULT 'EUR' NOT NULL,
	"status" "payment_status" DEFAULT 'pending' NOT NULL,
	"kind" "payment_kind" NOT NULL,
	"response_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"paid_at" timestamp with time zone,
	CONSTRAINT "payments_order_unique" UNIQUE("order")
);
--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "subscription_status" "subscription_status" DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "card_token" text;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "card_cof_txnid" text;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "card_brand" text;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "card_last4" text;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "current_period_end" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "canceled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_salon_id_salons_id_fk" FOREIGN KEY ("salon_id") REFERENCES "public"."salons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "payments_salon_idx" ON "payments" USING btree ("salon_id");