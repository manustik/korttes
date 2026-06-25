ALTER TABLE "customers" ADD COLUMN "accepted_terms_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "accepted_terms_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "workers" ADD COLUMN "accepted_terms_at" timestamp with time zone;