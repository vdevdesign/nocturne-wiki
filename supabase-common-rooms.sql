-- Common rooms: a private noticeboard for each house, a weekly house event,
-- a trophy shelf, and saved stars for the shared constellation.
-- Run supabase-house-games.sql first, then run this file in the Supabase SQL editor.
-- Safe to run more than once.

-- ---------- Helpers ----------
CREATE OR REPLACE FUNCTION public.common_room_house()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT p.house FROM public.profiles AS p WHERE p.id = auth.uid() $$;

CREATE OR REPLACE FUNCTION public.common_room_is_dm()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.profiles AS p WHERE p.id = auth.uid() AND p.role = 'dm') $$;

-- The name shown on notes. Looked up here so players cannot sign as someone else.
CREATE OR REPLACE FUNCTION public.common_room_name()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT CASE WHEN p.role = 'dm' THEN 'The Academy' ELSE COALESCE(
    (SELECT NULLIF(btrim(c.name), '') FROM public.characters AS c
      WHERE lower(c.id::text) = lower(split_part(p.email, '@', 1)) LIMIT 1),
    initcap(split_part(p.email, '@', 1)), 'A housemate') END
  FROM public.profiles AS p WHERE p.id = auth.uid()
$$;

REVOKE ALL ON FUNCTION public.common_room_house(), public.common_room_is_dm(), public.common_room_name() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.common_room_house(), public.common_room_is_dm(), public.common_room_name() TO authenticated;

-- ---------- Noticeboard ----------
CREATE TABLE IF NOT EXISTS public.common_room_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  house text NOT NULL CHECK (house IN ('phoenix', 'fox', 'selkie')),
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 400),
  pinned boolean NOT NULL DEFAULT false,
  author_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  author_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS common_room_notes_house_idx ON public.common_room_notes (house, pinned DESC, created_at DESC);

CREATE OR REPLACE FUNCTION public.sign_common_room_note()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  NEW.author_id := auth.uid();
  NEW.created_at := now();
  -- A DM may sign as any character; a blank name falls back to The Academy.
  IF public.common_room_is_dm() THEN
    NEW.author_name := COALESCE(NULLIF(left(btrim(NEW.author_name), 60), ''), public.common_room_name());
  ELSE
    NEW.author_name := public.common_room_name();
    NEW.pinned := false;
    IF (SELECT count(*) FROM public.common_room_notes AS n WHERE n.author_id = auth.uid()) >= 20 THEN
      RAISE EXCEPTION 'You have 20 notes on the board. Take one down before adding another.';
    END IF;
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION public.sign_common_room_note() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS sign_common_room_note ON public.common_room_notes;
CREATE TRIGGER sign_common_room_note BEFORE INSERT ON public.common_room_notes
  FOR EACH ROW EXECUTE FUNCTION public.sign_common_room_note();

ALTER TABLE public.common_room_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.common_room_notes FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.common_room_notes TO authenticated;
GRANT INSERT (house, body, pinned, author_name), UPDATE (pinned) ON public.common_room_notes TO authenticated;

DROP POLICY IF EXISTS common_room_notes_read ON public.common_room_notes;
CREATE POLICY common_room_notes_read ON public.common_room_notes FOR SELECT TO authenticated
  USING (house = (SELECT public.common_room_house()) OR (SELECT public.common_room_is_dm()));
DROP POLICY IF EXISTS common_room_notes_write ON public.common_room_notes;
CREATE POLICY common_room_notes_write ON public.common_room_notes FOR INSERT TO authenticated
  WITH CHECK (house = (SELECT public.common_room_house()) OR (SELECT public.common_room_is_dm()));
DROP POLICY IF EXISTS common_room_notes_pin ON public.common_room_notes;
CREATE POLICY common_room_notes_pin ON public.common_room_notes FOR UPDATE TO authenticated
  USING ((SELECT public.common_room_is_dm())) WITH CHECK ((SELECT public.common_room_is_dm()));
DROP POLICY IF EXISTS common_room_notes_remove ON public.common_room_notes;
CREATE POLICY common_room_notes_remove ON public.common_room_notes FOR DELETE TO authenticated
  USING (author_id = (SELECT auth.uid()) OR (SELECT public.common_room_is_dm()));

-- ---------- Weekly house event ----------
CREATE TABLE IF NOT EXISTS public.house_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  prompt text NOT NULL CHECK (char_length(btrim(prompt)) BETWEEN 1 AND 2000),
  points integer NOT NULL DEFAULT 10 CHECK (points BETWEEN 1 AND 50),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  winner_house text CHECK (winner_house IN ('phoenix', 'fox', 'selkie')),
  created_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS house_events_one_open ON public.house_events (status) WHERE status = 'open';

CREATE TABLE IF NOT EXISTS public.house_event_entries (
  event_id uuid NOT NULL REFERENCES public.house_events(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  house text NOT NULL CHECK (house IN ('phoenix', 'fox', 'selkie')),
  author_name text NOT NULL,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 1000),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, author_id)
);

ALTER TABLE public.house_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.house_event_entries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.house_events, public.house_event_entries FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.house_events TO authenticated;
GRANT INSERT (title, prompt, points) ON public.house_events TO authenticated;
GRANT SELECT ON public.house_event_entries TO authenticated;

DROP POLICY IF EXISTS house_events_read ON public.house_events;
CREATE POLICY house_events_read ON public.house_events FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS house_events_create ON public.house_events;
CREATE POLICY house_events_create ON public.house_events FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.common_room_is_dm()));
-- Closed events are kept, because their points have already been awarded.
DROP POLICY IF EXISTS house_events_remove ON public.house_events;
CREATE POLICY house_events_remove ON public.house_events FOR DELETE TO authenticated
  USING (status = 'open' AND (SELECT public.common_room_is_dm()));
DROP POLICY IF EXISTS house_event_entries_read ON public.house_event_entries;
CREATE POLICY house_event_entries_read ON public.house_event_entries FOR SELECT TO authenticated
  USING (house = (SELECT public.common_room_house()) OR (SELECT public.common_room_is_dm()));

-- Each player has one answer per event and may revise it until the event closes.
CREATE OR REPLACE FUNCTION public.answer_house_event(p_event_id uuid, p_body text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_house text := public.common_room_house();
BEGIN
  IF auth.uid() IS NULL OR v_house IS NULL THEN
    RAISE EXCEPTION 'Join a house before answering its event.';
  END IF;
  PERFORM 1 FROM public.house_events AS e WHERE e.id = p_event_id AND e.status = 'open' FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'This event has closed.'; END IF;
  INSERT INTO public.house_event_entries (event_id, author_id, house, author_name, body)
  VALUES (p_event_id, auth.uid(), v_house, public.common_room_name(), btrim(p_body))
  ON CONFLICT (event_id, author_id) DO UPDATE
    SET body = EXCLUDED.body, house = EXCLUDED.house, author_name = EXCLUDED.author_name, updated_at = now();
END
$$;

-- Event points are not tied to a match, so the award history must allow that.
ALTER TABLE public.house_point_awards ALTER COLUMN match_id DROP NOT NULL;

-- Closes an event once and pays the winning house. A null winner awards nothing.
CREATE OR REPLACE FUNCTION public.close_house_event(p_event_id uuid, p_winner text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_points integer;
BEGIN
  IF NOT public.common_room_is_dm() THEN RAISE EXCEPTION 'Only a DM can close a house event.'; END IF;
  IF p_winner IS NOT NULL AND p_winner NOT IN ('phoenix', 'fox', 'selkie') THEN
    RAISE EXCEPTION 'Choose a valid house.';
  END IF;
  UPDATE public.house_events SET status = 'closed', winner_house = p_winner, closed_at = now()
  WHERE id = p_event_id AND status = 'open' RETURNING points INTO v_points;
  IF NOT FOUND THEN RAISE EXCEPTION 'This event has already closed.'; END IF;
  IF p_winner IS NULL THEN RETURN 0; END IF;
  INSERT INTO public.house_point_awards (house, match_id, game, amount) VALUES (p_winner, NULL, 'house_event', v_points);
  INSERT INTO public.house_points (house, points) VALUES (p_winner, v_points)
  ON CONFLICT (house) DO UPDATE SET points = public.house_points.points + EXCLUDED.points;
  RETURN v_points;
END
$$;

REVOKE ALL ON FUNCTION public.answer_house_event(uuid, text), public.close_house_event(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.answer_house_event(uuid, text), public.close_house_event(uuid, text) TO authenticated;

-- ---------- Trophies ----------
-- The award history itself is DM-only, so this returns just what a house's trophy shelf shows:
-- one laurel per house event won, one star per constellation completed, and a cup for the
-- first tournament win and every fifth win after that. Any signed-in player may see any house's
-- shelf, because players can visit the other common rooms.
CREATE OR REPLACE FUNCTION public.house_trophies(p_house text)
RETURNS TABLE (kind text, title text, earned_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT t.kind, t.title, t.earned_at FROM (
    SELECT 'event' AS kind, e.title, e.closed_at AS earned_at
    FROM public.house_events AS e WHERE e.winner_house = p_house
    UNION ALL
    SELECT 'star', 'Constellation completed', a.created_at
    FROM public.house_point_awards AS a WHERE a.house = p_house AND a.game = 'shared_constellation'
    UNION ALL
    SELECT 'cup', CASE WHEN w.wins = 1 THEN 'First tournament win' ELSE w.wins || ' tournament wins' END, w.created_at
    FROM (
      SELECT a.created_at, row_number() OVER (ORDER BY a.created_at, a.id) AS wins
      FROM public.house_point_awards AS a JOIN public.matches AS m ON m.id = a.match_id
      WHERE a.house = p_house AND m.mode = 'tournament'
    ) AS w WHERE w.wins = 1 OR w.wins % 5 = 0
  ) AS t
  ORDER BY t.earned_at
$$;
REVOKE ALL ON FUNCTION public.house_trophies(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.house_trophies(text) TO authenticated;

-- ---------- Shared constellation ----------
-- Every star is saved, so a half-finished constellation survives everyone leaving the room.
-- Days and weeks both turn over at 6:00 AM Eastern; weeks start on Monday.
CREATE TABLE IF NOT EXISTS public.constellation_stars (
  house text NOT NULL CHECK (house IN ('phoenix', 'fox', 'selkie')),
  week date NOT NULL,
  space integer NOT NULL CHECK (space >= 0),
  placed_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  placed_day date NOT NULL,
  placed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (house, week, space),
  UNIQUE (placed_by, placed_day)
);
-- Read and written only through the functions below.
ALTER TABLE public.constellation_stars ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.constellation_stars FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.academy_day()
RETURNS date LANGUAGE sql STABLE
AS $$ SELECT ((now() AT TIME ZONE 'America/New_York') - interval '6 hours')::date $$;

-- Which shape a week uses, counting from 0 in the order of constellationShapes
-- in pages/games/SharedConstellation.jsx.
CREATE OR REPLACE FUNCTION public.constellation_shape(p_week date)
RETURNS integer LANGUAGE sql STABLE
AS $$
  SELECT (sum(ascii(c)) % 6)::integer
  FROM regexp_split_to_table(to_char(p_week, 'FMYYYY-FMMM-FMDD'), '') AS c
$$;

CREATE OR REPLACE FUNCTION public.get_constellation()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_house text := public.common_room_house();
  v_week date := date_trunc('week', public.academy_day())::date;
BEGIN
  IF auth.uid() IS NULL OR v_house IS NULL THEN
    RAISE EXCEPTION 'Join a house to see its constellation.';
  END IF;
  RETURN jsonb_build_object(
    'week', v_week,
    'shape', public.constellation_shape(v_week),
    'stars', (SELECT COALESCE(jsonb_agg(s.space ORDER BY s.placed_at), '[]'::jsonb)
      FROM public.constellation_stars AS s WHERE s.house = v_house AND s.week = v_week),
    'placed_today', EXISTS (SELECT 1 FROM public.constellation_stars AS s
      WHERE s.placed_by = auth.uid() AND s.placed_day = public.academy_day()),
    'completed', EXISTS (SELECT 1 FROM public.house_point_awards AS a
      WHERE a.house = v_house AND a.game = 'shared_constellation'
        AND a.created_at >= (v_week + time '06:00') AT TIME ZONE 'America/New_York')
  );
END
$$;

-- Saves one star. The star that completes the shape also awards the house its points.
CREATE OR REPLACE FUNCTION public.place_constellation_star(p_match_id uuid, p_space integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_house text := public.common_room_house();
  v_day date := public.academy_day();
  v_week date := date_trunc('week', v_day)::date;
  -- How many stars each shape needs, in the same order as constellationShapes.
  v_needed integer := (ARRAY[4, 5, 7, 6, 7, 7])[public.constellation_shape(v_week) + 1];
  v_awarded integer := 0;
BEGIN
  IF auth.uid() IS NULL OR v_house IS NULL THEN
    RAISE EXCEPTION 'Join a house before adding to its constellation.';
  END IF;
  IF p_space IS NULL OR p_space < 0 OR p_space >= v_needed THEN
    RAISE EXCEPTION 'Choose one of the glowing spaces.';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext(v_house), hashtext('constellation-stars'));
  IF (public.get_constellation() ->> 'completed')::boolean THEN
    RAISE EXCEPTION 'This week''s constellation is already complete.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.constellation_stars AS s WHERE s.placed_by = auth.uid() AND s.placed_day = v_day) THEN
    RAISE EXCEPTION 'You have already placed your star today. Come back tomorrow.';
  END IF;
  INSERT INTO public.constellation_stars (house, week, space, placed_by, placed_day)
  VALUES (v_house, v_week, p_space, auth.uid(), v_day)
  ON CONFLICT (house, week, space) DO NOTHING;
  IF NOT FOUND THEN RAISE EXCEPTION 'A housemate has already lit that space. Choose another.'; END IF;
  IF (SELECT count(*) FROM public.constellation_stars AS s WHERE s.house = v_house AND s.week = v_week) >= v_needed THEN
    v_awarded := public.award_constellation_points(p_match_id);
  END IF;
  RETURN public.get_constellation() || jsonb_build_object('awarded', v_awarded);
END
$$;

REVOKE ALL ON FUNCTION public.academy_day(), public.constellation_shape(date), public.get_constellation(),
  public.place_constellation_star(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_constellation(), public.place_constellation_star(uuid, integer) TO authenticated;

-- ---------- Live updates ----------
DO $$
DECLARE v_table text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN RETURN; END IF;
  FOREACH v_table IN ARRAY ARRAY['common_room_notes', 'house_events', 'house_event_entries'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = v_table) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_table);
    END IF;
  END LOOP;
END
$$;

NOTIFY pgrst, 'reload schema';
