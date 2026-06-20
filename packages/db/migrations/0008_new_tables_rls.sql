-- Deny-all RLS on the new tables; the API uses DATABASE_URL which bypasses RLS.
ALTER TABLE "sms_messages" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "discount_codes" ENABLE ROW LEVEL SECURITY;
