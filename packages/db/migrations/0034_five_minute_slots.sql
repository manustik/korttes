ALTER TABLE "salons" ALTER COLUMN "slot_granularity_minutes" SET DEFAULT 5;
--> statement-breakpoint
UPDATE "salons" SET "slot_granularity_minutes" = 5
WHERE "slot_granularity_minutes" <> 5;
