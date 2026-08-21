CREATE TABLE "stripe_events" (
	"id" text PRIMARY KEY NOT NULL,
	"event_type" text NOT NULL,
	"object_id" text,
	"processed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "provider" text DEFAULT 'redsys' NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "provider" SET DEFAULT 'stripe';--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "stripe_customer_id" text;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "stripe_subscription_id" text;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "stripe_price_id" text;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "stripe_subscription_status" text;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "stripe_cancel_at_period_end" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "salons" ADD CONSTRAINT "salons_stripe_customer_id_unique" UNIQUE("stripe_customer_id");--> statement-breakpoint
ALTER TABLE "salons" ADD CONSTRAINT "salons_stripe_subscription_id_unique" UNIQUE("stripe_subscription_id");
--> statement-breakpoint
ALTER TABLE "stripe_events" ENABLE ROW LEVEL SECURITY;
