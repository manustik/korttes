ALTER TABLE "salons" ADD COLUMN "billing_country" text DEFAULT 'AD' NOT NULL;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "billing_name" text;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "billing_tax_id" text;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "billing_parish" text;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "billing_address" text;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "billing_city" text;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "billing_zip" text;