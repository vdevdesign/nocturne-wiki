-- The Chat Boutique: name colours, glows, titles, portrait frames, dice, entrances and profile backgrounds.
-- Run this in the Supabase SQL editor after supabase-gold-gambling.sql. Safe to run more than once.
-- Then run supabase-gold-market.sql for area shops, DM favours, house projects and tavern rounds.
-- Prices live in public.shop_items and can be changed in the Supabase table editor; a rerun keeps them.
-- What each item looks like is in pages/ChatIdentity.js and pages/gold-shop.css, matched by id.

ALTER TABLE public.gold_transactions DROP CONSTRAINT IF EXISTS gold_transactions_transaction_type_check;
ALTER TABLE public.gold_transactions ADD CONSTRAINT gold_transactions_transaction_type_check
  CHECK (transaction_type IN ('game_win', 'wager', 'purchase', 'refund', 'dm_adjustment'));

CREATE TABLE IF NOT EXISTS public.shop_items (
  id text PRIMARY KEY,
  kind text NOT NULL,
  price integer NOT NULL CHECK (price > 0),
  sort smallint NOT NULL DEFAULT 0
);
ALTER TABLE public.shop_items DROP CONSTRAINT IF EXISTS shop_items_kind_check;
ALTER TABLE public.shop_items ADD CONSTRAINT shop_items_kind_check
  CHECK (kind IN ('color', 'glow', 'frame', 'title', 'dice', 'entrance', 'background'));
-- Items only the DM can see or wear.
ALTER TABLE public.shop_items ADD COLUMN IF NOT EXISTS dm_only boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.shop_purchases (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  item_id text NOT NULL REFERENCES public.shop_items(id) ON DELETE CASCADE,
  purchased_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, item_id)
);

-- What each person is wearing. Everyone signed in can read it, because chat shows it to everyone.
CREATE TABLE IF NOT EXISTS public.chat_styles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  color text REFERENCES public.shop_items(id) ON DELETE SET NULL,
  glow text REFERENCES public.shop_items(id) ON DELETE SET NULL,
  frame text REFERENCES public.shop_items(id) ON DELETE SET NULL
);
ALTER TABLE public.chat_styles
  ADD COLUMN IF NOT EXISTS title text REFERENCES public.shop_items(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS dice text REFERENCES public.shop_items(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS entrance text REFERENCES public.shop_items(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS entrance_lines text[] NOT NULL DEFAULT '{}' CHECK (cardinality(entrance_lines) <= 5),
  -- The short line on someone's mini profile in chat. Free, and separate from the character's public bio.
  ADD COLUMN IF NOT EXISTS mini_bio text CHECK (char_length(mini_bio) <= 160),
  ADD COLUMN IF NOT EXISTS background text REFERENCES public.shop_items(id) ON DELETE SET NULL;

-- Earlier versions of this file kept a single entrance_line. It becomes the first of the five.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'chat_styles' AND column_name = 'entrance_line'
  ) THEN
    UPDATE public.chat_styles SET entrance_lines = ARRAY[entrance_line]
    WHERE entrance_line IS NOT NULL AND cardinality(entrance_lines) = 0;
    ALTER TABLE public.chat_styles DROP COLUMN entrance_line;
  END IF;
END
$$;

ALTER TABLE public.shop_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_styles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.shop_items, public.shop_purchases, public.chat_styles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.shop_items, public.shop_purchases, public.chat_styles TO authenticated;

DROP POLICY IF EXISTS shop_items_read ON public.shop_items;
CREATE POLICY shop_items_read ON public.shop_items FOR SELECT TO authenticated
  USING (NOT dm_only OR EXISTS (SELECT 1 FROM public.profiles AS p WHERE p.id = (SELECT auth.uid()) AND lower(trim(p.role)) = 'dm'));
DROP POLICY IF EXISTS shop_purchases_read_own ON public.shop_purchases;
CREATE POLICY shop_purchases_read_own ON public.shop_purchases FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS chat_styles_read ON public.chat_styles;
CREATE POLICY chat_styles_read ON public.chat_styles FOR SELECT TO authenticated USING (true);

INSERT INTO public.shop_items (id, kind, price, sort) VALUES
  ('ember', 'color', 40, 1), ('rose', 'color', 40, 2), ('moss', 'color', 40, 3), ('lagoon', 'color', 40, 4),
  ('sky', 'color', 40, 5), ('violet', 'color', 40, 6), ('phoenix-fire', 'color', 120, 7),
  ('foxglove', 'color', 120, 8), ('selkie-tide', 'color', 120, 9), ('aurora', 'color', 160, 10),
  ('candlelight', 'glow', 80, 1), ('moonlight', 'glow', 80, 2), ('emberheart', 'glow', 80, 3),
  ('feywild', 'glow', 80, 4), ('heartbeat', 'glow', 180, 5),
  ('silver-band', 'frame', 60, 1), ('gilded-laurel', 'frame', 120, 2), ('thornwood', 'frame', 120, 3),
  ('moon-and-stars', 'frame', 150, 4), ('rune-circle', 'frame', 200, 5), ('dragon-crown', 'frame', 250, 6),
  ('slayer-of-doors', 'title', 30, 1), ('professional-bystander', 'title', 30, 2),
  ('not-a-mimic', 'title', 40, 3), ('snack-quartermaster', 'title', 40, 4), ('roller-of-ones', 'title', 50, 5),
  ('midnight-librarian', 'title', 60, 6), ('romancer-of-random-objects', 'title', 75, 7),
  ('friend-to-owlbears', 'title', 75, 8), ('twice-cursed', 'title', 90, 9), ('last-one-standing', 'title', 150, 10),
  ('verdant-dice', 'dice', 60, 1), ('frostglass-dice', 'dice', 60, 2), ('deepwater-dice', 'dice', 90, 3),
  ('dragonfire-dice', 'dice', 90, 4), ('starfall-dice', 'dice', 140, 5), ('solid-gold-dice', 'dice', 180, 6),
  ('drifting-petals', 'entrance', 100, 1), ('smoke-and-mirrors', 'entrance', 100, 2), ('thunderclap', 'entrance', 150, 3),
  ('raven-flock', 'entrance', 150, 4), ('arcane-portal', 'entrance', 220, 5),
  -- Something for the bard on every shelf.
  ('troubadour', 'color', 120, 11), ('limelight', 'glow', 80, 6), ('minstrels-ring', 'frame', 150, 8),
  ('one-hit-wonder', 'title', 60, 11), ('virtuoso-dice', 'dice', 140, 7), ('opening-number', 'entrance', 180, 6),
  ('emerald-scales', 'background', 80, 1), ('wyrmfire', 'background', 150, 2), ('dragons-hoard', 'background', 220, 3),
  ('wizards-library', 'background', 100, 4), ('summoning-circle', 'background', 150, 5), ('astral-observatory', 'background', 180, 6),
  ('center-stage', 'background', 100, 7), ('moonlit-serenade', 'background', 150, 8), ('song-of-valor', 'background', 180, 9),
  ('dungeon-gate', 'background', 80, 10)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.shop_items (id, kind, price, sort, dm_only) VALUES ('dungeon-master', 'frame', 1, 7, true)
ON CONFLICT (id) DO NOTHING;

-- Buys everything in the cart at once: either all of it is paid for, or nothing is.
DROP FUNCTION IF EXISTS public.buy_shop_item(text);
CREATE OR REPLACE FUNCTION public.buy_shop_items(p_item_ids text[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_ids text[];
  v_found integer;
  v_total integer;
  v_balance integer;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in before buying anything.'; END IF;
  SELECT array_agg(DISTINCT cart.id) INTO v_ids FROM unnest(p_item_ids) AS cart(id);
  IF v_ids IS NULL THEN RAISE EXCEPTION 'Your cart is empty.'; END IF;

  -- Locking the wallet makes two purchases at once wait for each other.
  SELECT w.balance INTO v_balance FROM public.gold_wallets AS w WHERE w.user_id = v_user FOR UPDATE;
  SELECT count(*), sum(i.price) INTO v_found, v_total FROM public.shop_items AS i WHERE i.id = ANY (v_ids) AND NOT i.dm_only;
  IF v_found <> cardinality(v_ids) THEN RAISE EXCEPTION 'The shop does not sell that.'; END IF;
  IF EXISTS (SELECT 1 FROM public.shop_purchases AS b WHERE b.user_id = v_user AND b.item_id = ANY (v_ids)) THEN
    RAISE EXCEPTION 'You already own something in this cart. Reload the shop and try again.';
  END IF;
  IF COALESCE(v_balance, 0) < v_total THEN
    RAISE EXCEPTION 'That costs % gold and you have %.', v_total, COALESCE(v_balance, 0);
  END IF;

  INSERT INTO public.shop_purchases (user_id, item_id) SELECT v_user, unnest(v_ids);
  UPDATE public.gold_wallets SET balance = balance - v_total, updated_at = now()
  WHERE user_id = v_user RETURNING balance INTO v_balance;
  INSERT INTO public.gold_transactions (user_id, amount, transaction_type, details)
  SELECT v_user, -i.price, 'purchase', jsonb_build_object('item', i.id)
  FROM public.shop_items AS i WHERE i.id = ANY (v_ids);
  RETURN jsonb_build_object('balance', v_balance);
END
$$;

-- Wears an owned item, or takes off whatever is in that slot when p_item_id is null.
-- DMs can wear everything in the shop without buying it.
CREATE OR REPLACE FUNCTION public.wear_shop_item(p_kind text, p_item_id text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_style public.chat_styles;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in to change how you look in chat.'; END IF;
  IF p_kind IS NULL OR p_kind NOT IN ('color', 'glow', 'frame', 'title', 'dice', 'entrance', 'background') THEN RAISE EXCEPTION 'That cannot be worn.'; END IF;
  IF p_item_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.shop_items AS i
    WHERE i.id = p_item_id AND i.kind = p_kind AND (
      EXISTS (SELECT 1 FROM public.shop_purchases AS b WHERE b.user_id = v_user AND b.item_id = i.id)
      OR EXISTS (SELECT 1 FROM public.profiles AS p WHERE p.id = v_user AND lower(trim(p.role)) = 'dm')
    )
  ) THEN
    RAISE EXCEPTION 'You do not own that yet.';
  END IF;

  INSERT INTO public.chat_styles (user_id) VALUES (v_user) ON CONFLICT DO NOTHING;
  UPDATE public.chat_styles SET
    color = CASE WHEN p_kind = 'color' THEN p_item_id ELSE color END,
    glow = CASE WHEN p_kind = 'glow' THEN p_item_id ELSE glow END,
    frame = CASE WHEN p_kind = 'frame' THEN p_item_id ELSE frame END,
    title = CASE WHEN p_kind = 'title' THEN p_item_id ELSE title END,
    dice = CASE WHEN p_kind = 'dice' THEN p_item_id ELSE dice END,
    entrance = CASE WHEN p_kind = 'entrance' THEN p_item_id ELSE entrance END,
    background = CASE WHEN p_kind = 'background' THEN p_item_id ELSE background END
  WHERE user_id = v_user RETURNING * INTO v_style;
  RETURN to_jsonb(v_style);
END
$$;

-- Up to five lines for a player's entrance; each entrance uses one at random. Free to change at any time.
DROP FUNCTION IF EXISTS public.set_entrance_line(text);
CREATE OR REPLACE FUNCTION public.set_entrance_lines(p_lines text[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_lines text[];
  v_style public.chat_styles;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in to write an entrance line.'; END IF;
  SELECT COALESCE(array_agg(tidy.line ORDER BY tidy.position), '{}') INTO v_lines
  FROM (
    SELECT regexp_replace(trim(given.line), '\s+', ' ', 'g') AS line, given.position
    FROM unnest(p_lines) WITH ORDINALITY AS given(line, position)
  ) AS tidy WHERE tidy.line <> '';
  IF cardinality(v_lines) > 5 THEN RAISE EXCEPTION 'You can save up to 5 entrance lines.'; END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_lines) AS saved(line) WHERE char_length(saved.line) > 100) THEN
    RAISE EXCEPTION 'Keep each entrance line to 100 characters.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.shop_purchases AS b JOIN public.shop_items AS i ON i.id = b.item_id
    WHERE b.user_id = v_user AND i.kind = 'entrance'
  ) AND NOT EXISTS (SELECT 1 FROM public.profiles AS p WHERE p.id = v_user AND lower(trim(p.role)) = 'dm') THEN
    RAISE EXCEPTION 'Buy an entrance first.';
  END IF;
  INSERT INTO public.chat_styles (user_id, entrance_lines) VALUES (v_user, v_lines)
  ON CONFLICT (user_id) DO UPDATE SET entrance_lines = EXCLUDED.entrance_lines
  RETURNING * INTO v_style;
  RETURN to_jsonb(v_style);
END
$$;

CREATE OR REPLACE FUNCTION public.set_mini_bio(p_bio text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_bio text := NULLIF(regexp_replace(trim(COALESCE(p_bio, '')), '\s+', ' ', 'g'), '');
  v_style public.chat_styles;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in to write a mini profile bio.'; END IF;
  IF char_length(v_bio) > 160 THEN RAISE EXCEPTION 'Keep your mini profile bio to 160 characters.'; END IF;
  INSERT INTO public.chat_styles (user_id, mini_bio) VALUES (v_user, v_bio)
  ON CONFLICT (user_id) DO UPDATE SET mini_bio = EXCLUDED.mini_bio
  RETURNING * INTO v_style;
  RETURN to_jsonb(v_style);
END
$$;

REVOKE ALL ON FUNCTION public.buy_shop_items(text[]), public.wear_shop_item(text, text), public.set_entrance_lines(text[]), public.set_mini_bio(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.buy_shop_items(text[]), public.wear_shop_item(text, text), public.set_entrance_lines(text[]), public.set_mini_bio(text) TO authenticated;

-- ===================== WHAT A CHAT MESSAGE CARRIES =====================
-- `entrance` is a copy of the sender's entrance and the line picked for it, kept on their first public message in each chat so it
-- can be replayed later. `round` marks a tavern round (supabase-gold-market.sql). This trigger is the
-- only thing that fills either in, so nobody can send one they have not paid for.
ALTER TABLE public.session_messages
  ADD COLUMN IF NOT EXISTS entrance jsonb,
  ADD COLUMN IF NOT EXISTS round jsonb;

CREATE OR REPLACE FUNCTION public.dress_session_message()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    NEW.entrance := OLD.entrance;
    NEW.round := OLD.round;
    RETURN NEW;
  END IF;
  NEW.entrance := NULL;
  -- buy_tavern_round sets this for its own insert only.
  NEW.round := NULLIF(current_setting('nocturne.tavern_round', true), '')::jsonb;
  IF NOT COALESCE(NEW.is_whisper, false) AND NEW.sender_id IS NOT NULL
    -- Nobody can make someone else's entrance for them.
    AND NEW.sender_id::text = auth.uid()::text
    AND NOT EXISTS (
      SELECT 1 FROM public.session_messages AS m
      WHERE m.session_id = NEW.session_id AND m.sender_id = NEW.sender_id AND NOT COALESCE(m.is_whisper, false)
    ) THEN
    SELECT jsonb_build_object('style', s.entrance,
      'line', COALESCE(s.entrance_lines[1 + floor(random() * cardinality(s.entrance_lines))::integer], '')) INTO NEW.entrance
    FROM public.chat_styles AS s WHERE s.user_id = NEW.sender_id AND s.entrance IS NOT NULL;
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION public.dress_session_message() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS dress_session_message ON public.session_messages;
CREATE TRIGGER dress_session_message BEFORE INSERT OR UPDATE ON public.session_messages
  FOR EACH ROW EXECUTE FUNCTION public.dress_session_message();

-- Lets open chats repaint a name as soon as its owner changes it.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
    AND NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'chat_styles'
    ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_styles;
  END IF;
END
$$;

NOTIFY pgrst, 'reload schema';
