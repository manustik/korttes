-- Same deny-all RLS policy as the rest of the schema (see 0001).
ALTER TABLE "customers" ENABLE ROW LEVEL SECURITY;
