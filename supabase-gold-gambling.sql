-- Run after supabase-house-games.sql; rerun to install updated gold reward functions.

CREATE TABLE IF NOT EXISTS public.gold_wallets (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  balance integer NOT NULL DEFAULT 0 CHECK (balance >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.gold_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount integer NOT NULL CHECK (amount <> 0),
  transaction_type text NOT NULL CHECK (transaction_type IN ('game_win', 'wager')),
  source_match_id uuid REFERENCES public.matches(id) ON DELETE SET NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source_match_id)
);

ALTER TABLE public.gold_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gold_transactions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.gold_wallets FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.gold_transactions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.gold_wallets TO authenticated;
GRANT SELECT ON TABLE public.gold_transactions TO authenticated;

DROP POLICY IF EXISTS gold_wallets_read_own ON public.gold_wallets;
CREATE POLICY gold_wallets_read_own
  ON public.gold_wallets
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND profiles.role = 'dm'
    )
  );

DROP POLICY IF EXISTS gold_transactions_read_own ON public.gold_transactions;
CREATE POLICY gold_transactions_read_own
  ON public.gold_transactions
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.award_rune_duel_gold()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_winner_id uuid;
  v_awarded_today integer;
  v_award integer;
  v_day_start timestamptz;
  v_transaction_id uuid;
BEGIN
  IF OLD.status = 'finished' OR NEW.status <> 'finished'
    OR NEW.mode <> 'tournament' OR NEW.game <> 'rune_duel'
    OR NEW.winner_house IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT mp.user_id INTO v_winner_id
  FROM public.match_players AS mp
  WHERE mp.match_id = NEW.id AND mp.house = NEW.winner_house
  LIMIT 1;
  IF v_winner_id IS NULL THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_winner_id::text), hashtext('gold-game-award'));
  v_day_start := date_trunc('day', clock_timestamp() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
  SELECT COALESCE(sum(t.amount), 0)::integer INTO v_awarded_today
  FROM public.gold_transactions AS t
  WHERE t.user_id = v_winner_id
    AND t.transaction_type = 'game_win'
    AND t.created_at >= v_day_start;
  v_award := least(10, greatest(0, 50 - v_awarded_today));
  IF v_award <= 0 THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.gold_transactions (user_id, amount, transaction_type, source_match_id)
  VALUES (v_winner_id, v_award, 'game_win', NEW.id)
  ON CONFLICT (source_match_id) DO NOTHING
  RETURNING id INTO v_transaction_id;

  IF v_transaction_id IS NOT NULL THEN
    INSERT INTO public.gold_wallets (user_id, balance)
    VALUES (v_winner_id, v_award)
    ON CONFLICT (user_id) DO UPDATE
      SET balance = public.gold_wallets.balance + EXCLUDED.balance,
          updated_at = now();
  END IF;
  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION public.award_rune_duel_gold() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS award_rune_duel_gold_on_finish ON public.matches;
CREATE TRIGGER award_rune_duel_gold_on_finish
  AFTER UPDATE OF status ON public.matches
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.award_rune_duel_gold();

CREATE OR REPLACE FUNCTION public.claim_ashborn_gold()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_day_start timestamptz;
  v_awarded_today integer;
  v_already_claimed boolean;
  v_award integer;
  v_balance integer;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Sign in before claiming Ashborn gold.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_user_id::text), hashtext('gold-game-award'));
  v_day_start := date_trunc('day', clock_timestamp() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';

  INSERT INTO public.gold_wallets (user_id, balance)
  VALUES (v_user_id, 0)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT w.balance INTO v_balance
  FROM public.gold_wallets AS w
  WHERE w.user_id = v_user_id;

  SELECT EXISTS (
    SELECT 1
    FROM public.gold_transactions AS t
    WHERE t.user_id = v_user_id
      AND t.transaction_type = 'game_win'
      AND t.details->>'game' = 'five_nights_at_ashborns'
      AND t.created_at >= v_day_start
  ) INTO v_already_claimed;

  SELECT COALESCE(sum(t.amount), 0)::integer INTO v_awarded_today
  FROM public.gold_transactions AS t
  WHERE t.user_id = v_user_id
    AND t.transaction_type = 'game_win'
    AND t.created_at >= v_day_start;

  v_award := CASE
    WHEN v_already_claimed THEN 0
    ELSE least(10, greatest(0, 50 - v_awarded_today))
  END;

  IF v_award > 0 THEN
    INSERT INTO public.gold_transactions (user_id, amount, transaction_type, details)
    VALUES (
      v_user_id,
      v_award,
      'game_win',
      jsonb_build_object('game', 'five_nights_at_ashborns')
    );

    UPDATE public.gold_wallets
    SET balance = balance + v_award, updated_at = now()
    WHERE user_id = v_user_id
    RETURNING balance INTO v_balance;
  END IF;

  RETURN jsonb_build_object('awarded', v_award, 'balance', v_balance);
END
$$;

REVOKE ALL ON FUNCTION public.claim_ashborn_gold() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_ashborn_gold() TO authenticated;

CREATE OR REPLACE FUNCTION public.place_gold_wager(p_wager integer, p_guess text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_balance integer;
  v_result text;
  v_payout integer;
  v_new_balance integer;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Sign in before placing a wager.';
  END IF;
  IF p_wager IS NULL OR p_wager < 1 OR p_wager > 100 THEN
    RAISE EXCEPTION 'Wagers must be between 1 and 100 gold.';
  END IF;
  IF p_guess IS NULL OR p_guess NOT IN ('heads', 'tails') THEN
    RAISE EXCEPTION 'Choose heads or tails.';
  END IF;

  INSERT INTO public.gold_wallets (user_id, balance)
  VALUES (v_user_id, 0)
  ON CONFLICT (user_id) DO NOTHING;
  SELECT w.balance INTO v_balance
  FROM public.gold_wallets AS w
  WHERE w.user_id = v_user_id
  FOR UPDATE;
  IF v_balance < p_wager THEN
    RAISE EXCEPTION 'Not enough gold for that wager.';
  END IF;

  v_result := CASE WHEN random() < 0.5 THEN 'heads' ELSE 'tails' END;
  v_payout := CASE WHEN v_result = p_guess THEN p_wager * 2 ELSE 0 END;
  v_new_balance := v_balance - p_wager + v_payout;

  UPDATE public.gold_wallets
  SET balance = v_new_balance, updated_at = now()
  WHERE user_id = v_user_id;
  INSERT INTO public.gold_transactions (user_id, amount, transaction_type, details)
  VALUES (
    v_user_id,
    v_payout - p_wager,
    'wager',
    jsonb_build_object('stake', p_wager, 'guess', p_guess, 'result', v_result, 'payout', v_payout)
  );

  RETURN jsonb_build_object(
    'balance', v_new_balance,
    'result', v_result,
    'payout', v_payout,
    'net', v_payout - p_wager
  );
END
$$;

REVOKE ALL ON FUNCTION public.place_gold_wager(integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.place_gold_wager(integer, text) TO authenticated;

NOTIFY pgrst, 'reload schema';