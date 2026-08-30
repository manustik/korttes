ALTER TABLE "waitlist_entries" ADD COLUMN "option_ids" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "waitlist_entries" ADD CONSTRAINT "waitlist_option_ids_array_check"
	CHECK (jsonb_typeof("option_ids") = 'array');
