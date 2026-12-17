-- Lets the DM open and close new sign-ups from DM Controls.
-- Run once in the Supabase SQL editor. Safe to run again: the current setting is kept.
-- Sign-ups start open, as they are now. While they are closed no account can be created at all,
-- including from the Supabase dashboard. Existing accounts sign in as usual.

BEGIN;

CREATE TABLE IF NOT EXISTS public.signup_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  is_open boolean NOT NULL DEFAULT true
);
INSERT INTO public.signup_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- Only the functions below touch the table.
ALTER TABLE public.signup_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.signup_settings FROM PUBLIC, anon, authenticated;

-- The sign-in screen asks this before anyone has signed in.
CREATE OR REPLACE FUNCTION public.signups_open()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT COALESCE((SELECT s.is_open FROM public.signup_settings AS s WHERE s.id = 1), true) $$;

CREATE OR REPLACE FUNCTION public.set_signups_open(p_open boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles AS p WHERE p.id = auth.uid() AND lower(trim(p.role)) = 'dm') THEN
    RAISE EXCEPTION 'Only the DM can open or close sign-ups.';
  END IF;
  IF p_open IS NULL THEN RAISE EXCEPTION 'Choose open or closed.'; END IF;
  INSERT INTO public.signup_settings (id, is_open) VALUES (1, p_open)
  ON CONFLICT (id) DO UPDATE SET is_open = EXCLUDED.is_open;
  RETURN p_open;
END
$$;

-- The site only hides the form. This is what stops an account from being made.
CREATE OR REPLACE FUNCTION public.refuse_closed_signups()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.signups_open() THEN RAISE EXCEPTION 'New sign-ups are closed.'; END IF;
  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION public.signups_open(), public.set_signups_open(boolean), public.refuse_closed_signups() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.signups_open() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_signups_open(boolean) TO authenticated;

DROP TRIGGER IF EXISTS refuse_closed_signups ON auth.users;
CREATE TRIGGER refuse_closed_signups BEFORE INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.refuse_closed_signups();

NOTIFY pgrst, 'reload schema';

COMMIT;
