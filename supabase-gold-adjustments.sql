-- Lets a DM give or take a player's gold from Restricted Archives > Party.
-- Run after supabase-gold-gambling.sql. Safe to run again.

ALTER TABLE public.gold_transactions DROP CONSTRAINT IF EXISTS gold_transactions_transaction_type_check;
ALTER TABLE public.gold_transactions ADD CONSTRAINT gold_transactions_transaction_type_check
  CHECK (transaction_type IN ('game_win', 'wager', 'purchase', 'refund', 'dm_adjustment')); -- same list as supabase-chat-boutique.sql

-- Adds (or, with a negative amount, takes) gold, records it, and returns the player's new balance.
CREATE OR REPLACE FUNCTION public.adjust_player_gold(p_user uuid, p_amount integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_balance integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles AS p WHERE p.id = auth.uid() AND lower(trim(p.role)) = 'dm') THEN
    RAISE EXCEPTION 'Only a DM can change a player''s gold.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles AS p WHERE p.id = p_user AND lower(trim(p.role)) IS DISTINCT FROM 'dm') THEN
    RAISE EXCEPTION 'Choose a player.';
  END IF;
  IF p_amount IS NULL OR p_amount = 0 OR p_amount NOT BETWEEN -100000 AND 100000 THEN
    RAISE EXCEPTION 'Enter between 1 and 100,000 gold.';
  END IF;

  INSERT INTO public.gold_wallets (user_id, balance) VALUES (p_user, 0) ON CONFLICT (user_id) DO NOTHING;
  -- Locking the wallet makes this wait for a purchase that is already under way.
  SELECT w.balance INTO v_balance FROM public.gold_wallets AS w WHERE w.user_id = p_user FOR UPDATE;
  IF v_balance + p_amount < 0 THEN
    RAISE EXCEPTION 'They only have % gold.', v_balance;
  END IF;

  UPDATE public.gold_wallets SET balance = balance + p_amount, updated_at = now()
  WHERE user_id = p_user RETURNING balance INTO v_balance;
  INSERT INTO public.gold_transactions (user_id, amount, transaction_type, details)
  VALUES (p_user, p_amount, 'dm_adjustment', jsonb_build_object('by', auth.uid()));
  RETURN v_balance;
END
$$;

REVOKE ALL ON FUNCTION public.adjust_player_gold(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.adjust_player_gold(uuid, integer) TO authenticated;

NOTIFY pgrst, 'reload schema';
