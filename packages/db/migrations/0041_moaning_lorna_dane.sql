ALTER TABLE "salons" ADD COLUMN "access_suspended" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "salons" ADD COLUMN "free_stylist_id" uuid;
--> statement-breakpoint
-- Legacy canceled accounts were inaccessible. Preserve that state until the
-- superadmin explicitly restores them to Free; old rows cannot distinguish a
-- billing cancellation from an administrative suspension reliably.
UPDATE "salons" SET "access_suspended" = true WHERE "subscription_status" = 'canceled';
--> statement-breakpoint
-- Keep invariant functions outside the Data API schema. Existing tables retain
-- their deny-all RLS; only the server's database role may change plan state.
CREATE SCHEMA IF NOT EXISTS korttes_private;
--> statement-breakpoint
REVOKE ALL ON SCHEMA korttes_private FROM PUBLIC;
--> statement-breakpoint
CREATE FUNCTION korttes_private.enforce_booking_plan() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  owner_salon public.salons%ROWTYPE;
  selected_id uuid;
  month_start timestamptz;
  month_end timestamptz;
  used integer;
BEGIN
  IF NEW.status = 'cancelled' THEN RETURN NEW; END IF;
  -- Row lock serializes all booking sources and moves across API replicas.
  SELECT * INTO owner_salon FROM public.salons WHERE id = NEW.salon_id FOR UPDATE;
  IF owner_salon.access_suspended THEN
    RAISE EXCEPTION 'salon_suspended' USING ERRCODE = 'P0001';
  END IF;
  IF owner_salon.subscription_status = 'active' AND owner_salon.current_period_end > now() THEN
    RETURN NEW;
  END IF;
  -- Updating an existing appointment without changing its professional retains
  -- management access to the old team after downgrade.
  IF TG_OP = 'INSERT' OR NEW.stylist_id IS DISTINCT FROM OLD.stylist_id
    OR NEW.salon_id IS DISTINCT FROM OLD.salon_id OR OLD.status = 'cancelled' THEN
    SELECT id INTO selected_id FROM public.stylists
      WHERE salon_id = NEW.salon_id AND is_active
      ORDER BY (id = owner_salon.free_stylist_id) DESC NULLS LAST, sort_order, created_at, id LIMIT 1;
    IF selected_id IS NULL OR NEW.stylist_id IS DISTINCT FROM selected_id THEN
      RAISE EXCEPTION 'free_professional_limit' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  month_start := date_trunc('month', NEW.starts_at AT TIME ZONE owner_salon.timezone) AT TIME ZONE owner_salon.timezone;
  month_end := (date_trunc('month', NEW.starts_at AT TIME ZONE owner_salon.timezone) + interval '1 month') AT TIME ZONE owner_salon.timezone;
  IF TG_OP = 'UPDATE' AND OLD.status <> 'cancelled' AND OLD.salon_id = NEW.salon_id
    AND OLD.starts_at >= month_start AND OLD.starts_at < month_end THEN RETURN NEW; END IF;
  SELECT count(*) INTO used FROM public.bookings
    WHERE salon_id = NEW.salon_id AND status <> 'cancelled'
      AND starts_at >= month_start AND starts_at < month_end AND id <> NEW.id;
  IF used >= 30 THEN RAISE EXCEPTION 'free_booking_limit' USING ERRCODE = 'P0001'; END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER bookings_plan_limit BEFORE INSERT OR UPDATE OF starts_at, stylist_id, status, salon_id
ON public.bookings FOR EACH ROW EXECUTE FUNCTION korttes_private.enforce_booking_plan();
--> statement-breakpoint
CREATE FUNCTION korttes_private.enforce_professional_plan() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE owner_salon public.salons%ROWTYPE;
BEGIN
  IF NOT NEW.is_active THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND OLD.is_active AND OLD.salon_id = NEW.salon_id THEN RETURN NEW; END IF;
  SELECT * INTO owner_salon FROM public.salons WHERE id = NEW.salon_id FOR UPDATE;
  IF owner_salon.access_suspended THEN RAISE EXCEPTION 'salon_suspended' USING ERRCODE = 'P0001'; END IF;
  IF owner_salon.subscription_status = 'active' AND owner_salon.current_period_end > now() THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM public.stylists WHERE salon_id = NEW.salon_id AND is_active AND id <> NEW.id) THEN
    RAISE EXCEPTION 'free_professional_limit' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER stylists_plan_limit BEFORE INSERT OR UPDATE OF is_active, salon_id
ON public.stylists FOR EACH ROW EXECUTE FUNCTION korttes_private.enforce_professional_plan();
--> statement-breakpoint
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA korttes_private FROM PUBLIC;
