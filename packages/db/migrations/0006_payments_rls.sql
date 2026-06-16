-- Same deny-all RLS as the rest of the schema (see 0001). API uses DATABASE_URL.
ALTER TABLE "payments" ENABLE ROW LEVEL SECURITY;
