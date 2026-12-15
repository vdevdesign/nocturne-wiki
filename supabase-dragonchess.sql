-- Dragonchess house matches: one player from each of two houses, with every move saved.
-- Run supabase-house-games.sql first, then run this file in the Supabase SQL editor.
-- Safe to run more than once.
--
-- Matches live in public.matches with game = 'dragonchess'. The challenger (house_a) plays
-- Gold and moves first. matches.state holds:
--   moves    ["2e2-2e3", ...]  every move in order, as level + file + rank
--   reports  {"house_a": "gold", ...}  how each player's board says the game ended
--   result   'gold', 'shadow' or 'draw' once finished; resigned: 'Gold' or 'Shadow'
-- The database checks who is moving and whose turn it is. Each player's board checks that moves
-- are legal, so a win only counts once both boards agree on it, or when a player resigns.

-- Each player may have one open challenge of their own at a time.
CREATE UNIQUE INDEX IF NOT EXISTS matches_one_open_dragonchess_per_creator
  ON public.matches (created_by)
  WHERE mode = 'tournament'
    AND game = 'dragonchess'
    AND status IN ('waiting', 'active')
    AND created_by IS NOT NULL;

-- Every unfinished match, plus the ten most recent finished ones.
CREATE OR REPLACE FUNCTION public.get_dragonchess_sessions()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to see Dragonchess matches.'; END IF;
  RETURN (
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', m.id,
      'house_a', m.house_a,
      'house_b', m.house_b,
      'status', m.status,
      'winner_house', m.winner_house,
      'resigned', m.state ->> 'resigned',
      'moves', jsonb_array_length(COALESCE(m.state -> 'moves', '[]'::jsonb)),
      'created_by', m.created_by,
      'created_at', m.created_at,
      'players', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'user_id', mp.user_id,
          'house', mp.house,
          'name', COALESCE(NULLIF(split_part(p.email, '@', 1), ''), 'Player')
        ) ORDER BY (mp.house = m.house_a) DESC)
        FROM public.match_players AS mp
        LEFT JOIN public.profiles AS p ON p.id = mp.user_id
        WHERE mp.match_id = m.id
      ), '[]'::jsonb)
    ) ORDER BY m.created_at DESC), '[]'::jsonb)
    FROM public.matches AS m
    WHERE m.mode = 'tournament' AND m.game = 'dragonchess'
      AND (m.status <> 'finished' OR m.id IN (
        SELECT recent.id FROM public.matches AS recent
        WHERE recent.mode = 'tournament' AND recent.game = 'dragonchess' AND recent.status = 'finished'
        ORDER BY recent.created_at DESC LIMIT 10
      ))
  );
END
$$;

-- Locks an active match and returns which side the caller plays: 'house_a' or 'house_b'.
CREATE OR REPLACE FUNCTION public.lock_dragonchess_seat(p_match_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_match public.matches;
  v_house text;
BEGIN
  SELECT * INTO v_match FROM public.matches AS m WHERE m.id = p_match_id FOR UPDATE;
  IF NOT FOUND OR v_match.mode <> 'tournament' OR v_match.game <> 'dragonchess' OR v_match.status <> 'active' THEN
    RAISE EXCEPTION 'This Dragonchess match is not active.';
  END IF;
  SELECT mp.house INTO v_house FROM public.match_players AS mp
  WHERE mp.match_id = p_match_id AND mp.user_id = auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'Only the two players may do that.'; END IF;
  RETURN CASE WHEN v_house = v_match.house_a THEN 'house_a' ELSE 'house_b' END;
END
$$;

CREATE OR REPLACE FUNCTION public.submit_dragonchess_move(p_match_id uuid, p_ply integer, p_from text, p_to text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_seat text := public.lock_dragonchess_seat(p_match_id);
  v_match public.matches;
  v_moves jsonb;
BEGIN
  SELECT * INTO v_match FROM public.matches AS m WHERE m.id = p_match_id;
  v_moves := COALESCE(v_match.state -> 'moves', '[]'::jsonb);
  IF p_ply IS DISTINCT FROM jsonb_array_length(v_moves) + 1 THEN
    RAISE EXCEPTION 'Your board was out of date. It has been refreshed.';
  END IF;
  IF v_seat <> (CASE WHEN p_ply % 2 = 1 THEN 'house_a' ELSE 'house_b' END) THEN
    RAISE EXCEPTION 'It is your opponent''s turn.';
  END IF;
  IF p_from IS NULL OR p_to IS NULL OR p_from = p_to
    OR p_from !~ '^[123][a-l][1-8]$' OR p_to !~ '^[123][a-l][1-8]$' THEN
    RAISE EXCEPTION 'That is not a valid move.';
  END IF;
  IF p_ply > 2000 THEN RAISE EXCEPTION 'This match has reached its move limit.'; END IF;
  -- A new move means the game went on, so any earlier report of its ending is dropped.
  UPDATE public.matches
  SET state = (state - 'reports') || jsonb_build_object('moves', v_moves || to_jsonb(p_from || '-' || p_to))
  WHERE id = p_match_id
  RETURNING * INTO v_match;
  RETURN to_jsonb(v_match);
END
$$;

-- Ends a locked match and pays the winning house through finish_match, which applies
-- the usual 1 point per win and 5 points per day limit. A null winner is a draw.
CREATE OR REPLACE FUNCTION public.close_dragonchess_match(p_match_id uuid, p_winner_seat text, p_state jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_match public.matches;
BEGIN
  UPDATE public.matches
  SET status = 'finished',
      winner_house = CASE p_winner_seat WHEN 'house_a' THEN house_a WHEN 'house_b' THEN house_b END,
      state = state || p_state || jsonb_build_object('result',
        CASE p_winner_seat WHEN 'house_a' THEN 'gold' WHEN 'house_b' THEN 'shadow' ELSE 'draw' END)
  WHERE id = p_match_id;
  IF p_winner_seat IS NOT NULL THEN PERFORM public.finish_match(p_match_id); END IF;
  SELECT * INTO v_match FROM public.matches AS m WHERE m.id = p_match_id;
  RETURN to_jsonb(v_match);
END
$$;

-- Sent by each player's board when it sees checkmate or a draw. The match ends when both agree.
CREATE OR REPLACE FUNCTION public.report_dragonchess_result(p_match_id uuid, p_ply integer, p_result text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_seat text := public.lock_dragonchess_seat(p_match_id);
  v_match public.matches;
  v_reports jsonb;
BEGIN
  IF p_result IS NULL OR p_result NOT IN ('gold', 'shadow', 'draw') THEN
    RAISE EXCEPTION 'That is not a valid result.';
  END IF;
  SELECT * INTO v_match FROM public.matches AS m WHERE m.id = p_match_id;
  IF p_ply IS DISTINCT FROM jsonb_array_length(COALESCE(v_match.state -> 'moves', '[]'::jsonb)) THEN
    RAISE EXCEPTION 'Your board was out of date. It has been refreshed.';
  END IF;
  v_reports := COALESCE(v_match.state -> 'reports', '{}'::jsonb) || jsonb_build_object(v_seat, p_result);
  IF v_reports ->> 'house_a' = v_reports ->> 'house_b' THEN
    RETURN public.close_dragonchess_match(p_match_id,
      CASE p_result WHEN 'gold' THEN 'house_a' WHEN 'shadow' THEN 'house_b' END,
      jsonb_build_object('reports', v_reports));
  END IF;
  UPDATE public.matches SET state = state || jsonb_build_object('reports', v_reports)
  WHERE id = p_match_id RETURNING * INTO v_match;
  RETURN to_jsonb(v_match);
END
$$;

CREATE OR REPLACE FUNCTION public.resign_dragonchess(p_match_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_seat text := public.lock_dragonchess_seat(p_match_id);
BEGIN
  RETURN public.close_dragonchess_match(p_match_id,
    CASE v_seat WHEN 'house_a' THEN 'house_b' ELSE 'house_a' END,
    jsonb_build_object('resigned', CASE v_seat WHEN 'house_a' THEN 'Gold' ELSE 'Shadow' END));
END
$$;

-- Players may withdraw their own waiting challenge. DMs may remove any unfinished match,
-- which is how to clear one that a player has abandoned. No points are awarded.
CREATE OR REPLACE FUNCTION public.remove_dragonchess_match(p_match_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_match public.matches;
  v_is_dm boolean := EXISTS (SELECT 1 FROM public.profiles AS p WHERE p.id = auth.uid() AND p.role = 'dm');
BEGIN
  SELECT * INTO v_match FROM public.matches AS m WHERE m.id = p_match_id FOR UPDATE;
  IF NOT FOUND OR v_match.mode <> 'tournament' OR v_match.game <> 'dragonchess' OR v_match.status = 'finished' THEN
    RAISE EXCEPTION 'This Dragonchess match is no longer open.';
  END IF;
  IF NOT v_is_dm AND NOT COALESCE(v_match.status = 'waiting' AND v_match.created_by = auth.uid(), false) THEN
    RAISE EXCEPTION 'You can only withdraw your own waiting challenge.';
  END IF;
  DELETE FROM public.matches WHERE id = p_match_id;
END
$$;

REVOKE ALL ON FUNCTION public.lock_dragonchess_seat(uuid),
  public.close_dragonchess_match(uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_dragonchess_sessions(),
  public.submit_dragonchess_move(uuid, integer, text, text),
  public.report_dragonchess_result(uuid, integer, text),
  public.resign_dragonchess(uuid), public.remove_dragonchess_match(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_dragonchess_sessions(),
  public.submit_dragonchess_move(uuid, integer, text, text),
  public.report_dragonchess_result(uuid, integer, text),
  public.resign_dragonchess(uuid), public.remove_dragonchess_match(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
