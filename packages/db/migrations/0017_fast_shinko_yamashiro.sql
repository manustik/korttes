ALTER TABLE "salons" ADD COLUMN "logo_url" text;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "public_notice" text;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "instagram" text;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "is_public" boolean DEFAULT true NOT NULL;