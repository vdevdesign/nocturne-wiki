-- Lets a DM add or remove house points by hand from Restricted Archives > House Points.
-- Run after supabase-house-games.sql. Safe to run again.

-- The history now also holds removals, which are negative, and entries that belong to no match.
ALTER TABLE public.house_point_awards ALTER COLUMN match_id DROP NOT NULL;
ALTER TABLE public.house_point_awards ADD COLUMN IF NOT EXISTS note text;
ALTER TABLE public.house_point_awards DROP CONSTRAINT IF EXISTS house_point_awards_amount_check;
ALTER TABLE public.house_point_awards ADD CONSTRAINT house_point_awards_amount_check
  CHECK (amount > 0 OR (amount < 0 AND game = 'dm_adjustment'));

-- Adds (or, with a negative amount, removes) points, records it, and returns the house's new total.
CREATE OR REPLACE FUNCTION public.adjust_house_points(p_house text, p_amount integer, p_note text DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_total integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles AS p WHERE p.id = auth.uid() AND p.role = 'dm') THEN
    RAISE EXCEPTION 'Only a DM can change house points.';
  END IF;
  IF p_house IS NULL OR p_house NOT IN ('phoenix', 'fox', 'selkie') THEN
    RAISE EXCEPTION 'Choose a valid house.';
  END IF;
  IF p_amount IS NULL OR p_amount = 0 OR p_amount NOT BETWEEN -1000 AND 1000 THEN
    RAISE EXCEPTION 'Enter between 1 and 1000 points.';
  END IF;

  INSERT INTO public.house_points (house, points) VALUES (p_house, 0) ON CONFLICT (house) DO NOTHING;
  SELECT points INTO v_total FROM public.house_points WHERE house = p_house FOR UPDATE;
  IF v_total + p_amount < 0 THEN
    RAISE EXCEPTION 'House % only has % points to remove.', initcap(p_house), v_total;
  END IF;

  UPDATE public.house_points SET points = points + p_amount WHERE house = p_house RETURNING points INTO v_total;
  INSERT INTO public.house_point_awards (house, match_id, game, amount, note)
  VALUES (p_house, NULL, 'dm_adjustment', p_amount, NULLIF(left(btrim(p_note), 200), ''));
  RETURN v_total;
END
$$;

REVOKE ALL ON FUNCTION public.adjust_house_points(text, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.adjust_house_points(text, integer, text) TO authenticated;

NOTIFY pgrst, 'reload schema';
