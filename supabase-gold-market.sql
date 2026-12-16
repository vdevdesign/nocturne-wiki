-- Ways to spend gold beyond chat looks: area shops, DM favours, house projects, tavern rounds and
-- potion hints and clues.
-- Run this in the Supabase SQL editor after supabase-potions.sql and supabase-chat-boutique.sql.
-- Safe to run more than once: prices, goods and areas you have changed are kept.
--
-- Balance: a win pays 10 gold and nobody earns more than 50 a day, so an active player makes roughly
-- 100 to 200 a week. A one-use item costs a day or two of wins; a permanent treasure costs weeks.

CREATE OR REPLACE FUNCTION public.is_campaign_dm()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.profiles AS p WHERE p.id = auth.uid() AND lower(trim(p.role)) = 'dm') $$;

CREATE OR REPLACE FUNCTION public.campaign_player_name(p_user uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT CASE WHEN lower(trim(p.role)) = 'dm' THEN 'DM' ELSE initcap(split_part(p.email, '@', 1)) END
  FROM public.profiles AS p WHERE p.id = p_user
$$;

REVOKE ALL ON FUNCTION public.is_campaign_dm(), public.campaign_player_name(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_campaign_dm() TO authenticated;

-- Takes gold from a wallet and records why. Only other database functions may call it.
-- The DM pays nothing, the same as in the Chat Boutique.
CREATE OR REPLACE FUNCTION public.spend_gold(p_user uuid, p_amount integer, p_details jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_balance integer;
BEGIN
  IF p_user IS NULL THEN RAISE EXCEPTION 'Sign in before spending gold.'; END IF;
  IF p_amount IS NULL OR p_amount < 1 THEN RAISE EXCEPTION 'Choose at least 1 gold.'; END IF;
  -- Locking the wallet makes two purchases at once wait for each other.
  SELECT w.balance INTO v_balance FROM public.gold_wallets AS w WHERE w.user_id = p_user FOR UPDATE;
  v_balance := COALESCE(v_balance, 0);
  IF EXISTS (SELECT 1 FROM public.profiles AS p WHERE p.id = p_user AND lower(trim(p.role)) = 'dm') THEN
    RETURN v_balance;
  END IF;
  IF v_balance < p_amount THEN
    RAISE EXCEPTION 'That costs % gold and you have %.', p_amount, v_balance;
  END IF;
  UPDATE public.gold_wallets SET balance = balance - p_amount, updated_at = now()
  WHERE user_id = p_user RETURNING balance INTO v_balance;
  INSERT INTO public.gold_transactions (user_id, amount, transaction_type, details)
  VALUES (p_user, -p_amount, 'purchase', p_details);
  RETURN v_balance;
END
$$;
REVOKE ALL ON FUNCTION public.spend_gold(uuid, integer, jsonb) FROM PUBLIC, anon, authenticated;

-- ===================== AREA SHOPS =====================
-- The DM sets where the party is. The shops of that area, and no others, appear on the Shops
-- page. The DM adds and edits areas, shops and goods on the site.
CREATE TABLE IF NOT EXISTS public.market_areas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 80),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.market_shops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  area_id uuid NOT NULL REFERENCES public.market_areas(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 60),
  blurb text NOT NULL DEFAULT '' CHECK (char_length(blurb) <= 400),
  image_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.market_goods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.market_shops(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 80),
  effect text NOT NULL DEFAULT '' CHECK (char_length(effect) <= 1000),
  value text NOT NULL DEFAULT '',
  price integer NOT NULL CHECK (price BETWEEN 1 AND 100000),
  per_rest smallint NOT NULL DEFAULT 1 CHECK (per_rest BETWEEN 1 AND 99), -- how many each player may buy per long rest
  once_only boolean NOT NULL DEFAULT false, -- a treasure: one per player, ever
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Where the party is now. No area means no shop is open.
CREATE TABLE IF NOT EXISTS public.market_state (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  area_id uuid REFERENCES public.market_areas(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.market_sales (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  good_id uuid NOT NULL REFERENCES public.market_goods(id) ON DELETE CASCADE,
  rest_id bigint NOT NULL,
  price integer NOT NULL,
  bought_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS market_sales_user_idx ON public.market_sales (user_id, good_id);

ALTER TABLE public.market_areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_shops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_goods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_sales ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.market_areas, public.market_shops, public.market_goods, public.market_state,
  public.market_sales FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.market_areas, public.market_shops, public.market_goods TO authenticated;
GRANT SELECT, UPDATE ON TABLE public.market_state TO authenticated;
GRANT SELECT ON TABLE public.market_sales TO authenticated;

-- Players can only see the area they are in, so a shop ahead of them stays a surprise.
DROP POLICY IF EXISTS market_areas_read ON public.market_areas;
CREATE POLICY market_areas_read ON public.market_areas FOR SELECT TO authenticated
  USING (id = (SELECT s.area_id FROM public.market_state AS s));
DROP POLICY IF EXISTS market_shops_read ON public.market_shops;
CREATE POLICY market_shops_read ON public.market_shops FOR SELECT TO authenticated
  USING (area_id = (SELECT s.area_id FROM public.market_state AS s));
DROP POLICY IF EXISTS market_goods_read ON public.market_goods;
CREATE POLICY market_goods_read ON public.market_goods FOR SELECT TO authenticated
  USING (shop_id IN (SELECT sh.id FROM public.market_shops AS sh)); -- only the shops they can already see
DROP POLICY IF EXISTS market_state_read ON public.market_state;
CREATE POLICY market_state_read ON public.market_state FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS market_sales_read ON public.market_sales;
CREATE POLICY market_sales_read ON public.market_sales FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_campaign_dm()));

DROP POLICY IF EXISTS market_areas_dm ON public.market_areas;
CREATE POLICY market_areas_dm ON public.market_areas FOR ALL TO authenticated
  USING ((SELECT public.is_campaign_dm())) WITH CHECK ((SELECT public.is_campaign_dm()));
DROP POLICY IF EXISTS market_shops_dm ON public.market_shops;
CREATE POLICY market_shops_dm ON public.market_shops FOR ALL TO authenticated
  USING ((SELECT public.is_campaign_dm())) WITH CHECK ((SELECT public.is_campaign_dm()));
DROP POLICY IF EXISTS market_goods_dm ON public.market_goods;
CREATE POLICY market_goods_dm ON public.market_goods FOR ALL TO authenticated
  USING ((SELECT public.is_campaign_dm())) WITH CHECK ((SELECT public.is_campaign_dm()));
DROP POLICY IF EXISTS market_state_dm ON public.market_state;
CREATE POLICY market_state_dm ON public.market_state FOR UPDATE TO authenticated
  USING ((SELECT public.is_campaign_dm())) WITH CHECK ((SELECT public.is_campaign_dm()));

-- Starter stock, added on the first run only, so anything changed or deleted on the site stays that way.
-- The party starts at the Academy.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.market_state) THEN RETURN; END IF;

  INSERT INTO public.market_areas (name) VALUES ('Elthizar Academy'), ('Zenith, Kirael'), ('Vardok'), ('Evron');

  INSERT INTO public.market_shops (area_id, name, blurb, image_url, created_at)
  SELECT a.id, s.name, s.blurb, s.image_url, now() + s.place * interval '1 second'
  FROM (VALUES
    (1, 'Elthizar Academy', 'Lost Property Counter', 'Everything here was left behind by somebody. Most of them graduated.', 'assets/places/academy-interior.jpg'),
    (2, 'Elthizar Academy', 'Flora & Fungi', 'Warm glass, wet earth, and something in the corner that leans toward you when you talk.', 'assets/places/flora-fungi-interior.jpg'),
    (3, 'Zenith, Kirael', 'Trilby Cafe', 'The pastries are excellent. Nobody at the next table casts quite the right shadow.', 'assets/places/zenith-trilby-cafe.jpg'),
    (4, 'Zenith, Kirael', 'Dockside Curios', 'Crates off the night boats, opened in front of you. The merchant never asks where they came from, and neither should you.', 'assets/places/zenith-docks.jpg'),
    (5, 'Vardok', 'The Banked Forge', 'Dragonkin smiths work with their own breath here. Mind your sleeves.', NULL),
    (6, 'Evron', 'The Honest Market', 'Plain goods at plain prices. The sign says so twice, which is a little worrying.', NULL)
  ) AS s(place, area, name, blurb, image_url)
  JOIN public.market_areas AS a ON a.name = s.area;

  INSERT INTO public.market_goods (shop_id, name, effect, value, price, per_rest, once_only)
  SELECT s.id, g.name, g.effect, g.value, g.price, g.per_rest, g.once_only
  FROM (VALUES
    ('Lost Property Counter', 'Someone Else''s Study Notes', 'Read for 1 minute to gain Advantage on the next Intelligence check you make within 1 hour. The notes then crumble.', '', 15, 2, false),
    ('Lost Property Counter', 'Signed Hall Pass', 'Show it once. One member of staff accepts that you are allowed to be where you are, and asks no more about it.', '', 35, 1, false),
    ('Lost Property Counter', 'Spell Scroll (Level 1)', 'Holds one level 1 spell, chosen with the DM when you buy it. Casting the spell uses up the scroll (save DC 13, attack bonus +5).', '50 gp', 50, 1, false),
    ('Lost Property Counter', 'Pearl of Power', 'Requires Attunement by a spellcaster. Take a Magic action to regain one expended spell slot of level 3 or lower. Usable once per dawn.', 'Uncommon', 350, 1, true),

    ('Flora & Fungi', 'Potion of Healing', 'You regain 2d4 + 2 Hit Points.', '50 gp', 30, 2, false),
    ('Flora & Fungi', 'Antitoxin', 'Drink as a Bonus Action to gain Advantage on saving throws to avoid or end the Poisoned condition for 1 hour.', '50 gp', 20, 2, false),
    ('Flora & Fungi', 'Glowcap Cluster', 'Crush it to shed dim light in a 10-foot radius for 1 hour. Anyone in the light cannot be Invisible.', '', 45, 1, false),
    ('Flora & Fungi', 'Listening Fern', 'Plant it and walk away. After 8 hours it repeats the last minute of speech it heard, once, and then wilts.', '', 60, 1, false),

    ('Trilby Cafe', 'Moon Tart', 'Eat during a Short Rest to gain 1d6 Temporary Hit Points. It tastes of a good day you had forgotten.', '', 15, 2, false),
    ('Trilby Cafe', 'Second Wind Espresso', 'Drink as a Bonus Action. For 1 minute your Speed increases by 10 feet and you cannot be Surprised.', '', 30, 1, false),
    ('Trilby Cafe', 'A Word from the Next Table', 'A stranger leans over and tells you one useful thing about Zenith. The DM chooses what, and it is true.', '', 50, 1, false),

    ('Dockside Curios', 'Borrowed Footstep', 'As a Bonus Action, cast Misty Step once without a spell slot. You arrive one heartbeat before you left.', '', 60, 1, false),
    ('Dockside Curios', 'Bottled Moonbeam', 'Break the bottle to cast Moonbeam once (save DC 13), with no Concentration needed. It lasts until the end of your next turn.', '', 55, 1, false),
    ('Dockside Curios', 'A Promise in Writing', 'Two willing creatures sign it. If either breaks the promise within 7 days, the other knows at once.', '', 45, 1, false),
    ('Dockside Curios', 'Cloak of Protection', 'Requires Attunement. You gain a +1 bonus to Armor Class and saving throws while you wear this cloak.', 'Uncommon', 400, 1, true),

    ('The Banked Forge', 'Alchemist''s Fire', 'When you take the Attack action, you can replace one attack with throwing this at a target within 20 feet. It makes a Dexterity save (DC 8 + your Dexterity modifier + your Proficiency Bonus) or takes 1d4 Fire damage and starts burning.', '50 gp', 20, 2, false),
    ('The Banked Forge', 'Ember Whetstone', 'Spend 1 minute sharpening one weapon. For 1 hour it deals an extra 1d4 Fire damage on a hit. The stone is then cold for good.', '', 45, 1, false),
    ('The Banked Forge', 'Shed Dragon Scale', 'When you take Acid, Cold, Fire, Lightning or Poison damage, use your Reaction to halve it. The scale then shatters.', '', 50, 1, false),
    ('The Banked Forge', 'Forge-keeper''s Draught', 'Drink as a Bonus Action to remove one level of Exhaustion.', '', 70, 1, false),
    ('The Banked Forge', 'Weapon, +1', 'A weapon of your choice, agreed with the DM. You have a +1 bonus to attack rolls and damage rolls made with it.', 'Uncommon', 400, 1, true),

    ('The Honest Market', 'Potion of Healing', 'You regain 2d4 + 2 Hit Points.', '50 gp', 25, 2, false),
    ('The Honest Market', 'Hired Hand for a Day', 'A cheerful local carries, fetches, holds the horses and knows a shortcut. They will not fight.', '', 35, 1, false),
    ('The Honest Market', 'Potion of Greater Healing', 'You regain 4d4 + 4 Hit Points.', '150 gp', 75, 1, false),
    ('The Honest Market', 'Bag of Holding', 'Holds up to 500 pounds, not exceeding 64 cubic feet, and always weighs 5 pounds.', 'Uncommon', 300, 1, true)
  ) AS g(shop, name, effect, value, price, per_rest, once_only)
  JOIN public.market_shops AS s ON s.name = g.shop;

  INSERT INTO public.market_state (id, area_id) SELECT 1, a.id FROM public.market_areas AS a WHERE a.name = 'Elthizar Academy';
END
$$;

-- What the signed-in player may still buy here, worked out from the current long rest.
CREATE OR REPLACE FUNCTION public.get_market_stock()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(jsonb_object_agg(g.id, CASE
    WHEN g.once_only THEN 1 - LEAST(1, (SELECT count(*) FROM public.market_sales AS s WHERE s.good_id = g.id AND s.user_id = auth.uid()))
    ELSE GREATEST(0, g.per_rest - (SELECT count(*) FROM public.market_sales AS s
      WHERE s.good_id = g.id AND s.user_id = auth.uid() AND s.rest_id = public.current_long_rest()))
  END), '{}'::jsonb)
  FROM public.market_goods AS g
  JOIN public.market_shops AS sh ON sh.id = g.shop_id
  JOIN public.market_state AS st ON st.area_id = sh.area_id
$$;

CREATE OR REPLACE FUNCTION public.buy_market_good(p_good_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_good public.market_goods;
  v_rest bigint := public.current_long_rest();
  v_balance integer;
  v_bought integer;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in before buying anything.'; END IF;
  IF public.is_campaign_dm() THEN RAISE EXCEPTION 'DM accounts have no inventory to put it in.'; END IF;
  SELECT g.* INTO v_good FROM public.market_goods AS g
  JOIN public.market_shops AS sh ON sh.id = g.shop_id
  JOIN public.market_state AS s ON s.area_id = sh.area_id WHERE g.id = p_good_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'That is not for sale where you are.'; END IF;

  -- Spending first locks the wallet, so two clicks at once cannot both pass the stock check below.
  v_balance := public.spend_gold(v_user, v_good.price, jsonb_build_object('good', v_good.name));
  SELECT count(*) INTO v_bought FROM public.market_sales AS s
  WHERE s.user_id = v_user AND s.good_id = v_good.id AND (v_good.once_only OR s.rest_id = v_rest);
  IF v_good.once_only AND v_bought > 0 THEN RAISE EXCEPTION 'There was only one of those for you, and you have bought it.'; END IF;
  IF v_bought >= v_good.per_rest THEN RAISE EXCEPTION 'Sold out until the next long rest.'; END IF;

  INSERT INTO public.market_sales (user_id, good_id, rest_id, price) VALUES (v_user, v_good.id, v_rest, v_good.price);
  INSERT INTO public.player_inventories (user_id, loot_id, item_name, item_description, item_value, quantity)
  VALUES (v_user, NULL, v_good.name, v_good.effect, v_good.value, 1);
  RETURN jsonb_build_object('balance', v_balance);
END
$$;

-- ===================== DM FAVOURS =====================
CREATE TABLE IF NOT EXISTS public.dm_favours (
  id text PRIMARY KEY,
  name text NOT NULL,
  blurb text NOT NULL,
  ask text NOT NULL, -- what the player is asked to write
  price integer NOT NULL CHECK (price > 0),
  sort smallint NOT NULL DEFAULT 0
);
INSERT INTO public.dm_favours (id, name, blurb, ask, price, sort) VALUES
  ('rumour', 'A true rumour', 'The DM tells you one true thing about the story that you did not know.', 'What would you like to hear about?', 60, 1),
  ('naming', 'Name something', 'A shop, a street, a dish or a very small dog in the world gets the name you choose.', 'What is it, and what is it called?', 90, 2),
  ('reroll', 'One reroll', 'Reroll one d20 in the next session, after seeing the result. You must use the new roll.', 'Anything the DM should know? (optional)', 120, 3),
  ('cameo', 'A cameo', 'A character of your choice turns up in a scene: a relative, a rival, someone who owes you money.', 'Who are they, and what do they want?', 150, 4),
  ('wish', 'A loot wish', 'Something you are hoping to find is placed somewhere ahead. Finding it is still up to you.', 'What are you hoping to find?', 250, 5)
ON CONFLICT (id) DO NOTHING;

-- The name and price are copied, so editing a favour later does not change old requests.
CREATE TABLE IF NOT EXISTS public.favour_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  player_name text NOT NULL,
  favour_name text NOT NULL,
  price integer NOT NULL,
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 500),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'granted', 'declined', 'withdrawn')),
  reply text NOT NULL DEFAULT '' CHECK (char_length(reply) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS favour_requests_one_pending ON public.favour_requests (user_id) WHERE status = 'pending';

ALTER TABLE public.dm_favours ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favour_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.dm_favours, public.favour_requests FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.dm_favours, public.favour_requests TO authenticated;
DROP POLICY IF EXISTS dm_favours_read ON public.dm_favours;
CREATE POLICY dm_favours_read ON public.dm_favours FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS favour_requests_read ON public.favour_requests;
CREATE POLICY favour_requests_read ON public.favour_requests FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_campaign_dm()));

CREATE OR REPLACE FUNCTION public.request_favour(p_favour_id text, p_note text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_favour public.dm_favours;
  v_balance integer;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in before asking for a favour.'; END IF;
  IF public.is_campaign_dm() THEN RAISE EXCEPTION 'You are the DM. Grant yourself one.'; END IF;
  SELECT * INTO v_favour FROM public.dm_favours AS f WHERE f.id = p_favour_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'That favour is not on offer.'; END IF;
  IF char_length(trim(COALESCE(p_note, ''))) > 500 THEN RAISE EXCEPTION 'Keep your note to 500 characters.'; END IF;

  v_balance := public.spend_gold(v_user, v_favour.price, jsonb_build_object('favour', v_favour.id));
  IF EXISTS (SELECT 1 FROM public.favour_requests AS r WHERE r.user_id = v_user AND r.status = 'pending') THEN
    RAISE EXCEPTION 'You already have a favour waiting for the DM.';
  END IF;
  INSERT INTO public.favour_requests (user_id, player_name, favour_name, price, note)
  VALUES (v_user, public.campaign_player_name(v_user), v_favour.name, v_favour.price, trim(COALESCE(p_note, '')));
  RETURN jsonb_build_object('balance', v_balance);
END
$$;

-- The DM grants or declines; a player can only withdraw their own. Anything but a grant is refunded.
CREATE OR REPLACE FUNCTION public.resolve_favour(p_request_id uuid, p_grant boolean, p_reply text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_dm boolean := public.is_campaign_dm();
  v_request public.favour_requests;
BEGIN
  SELECT * INTO v_request FROM public.favour_requests AS r WHERE r.id = p_request_id FOR UPDATE;
  IF NOT FOUND OR NOT (v_dm OR COALESCE(v_request.user_id = auth.uid(), false)) THEN
    RAISE EXCEPTION 'That request could not be found.';
  END IF;
  IF v_request.status <> 'pending' THEN RAISE EXCEPTION 'That request has already been answered.'; END IF;
  IF COALESCE(p_grant, false) AND NOT v_dm THEN RAISE EXCEPTION 'Only the DM can grant a favour.'; END IF;

  UPDATE public.favour_requests SET
    status = CASE WHEN COALESCE(p_grant, false) THEN 'granted' WHEN v_dm THEN 'declined' ELSE 'withdrawn' END,
    reply = CASE WHEN v_dm THEN left(trim(COALESCE(p_reply, '')), 1000) ELSE '' END,
    resolved_at = now()
  WHERE id = v_request.id;
  IF NOT COALESCE(p_grant, false) THEN
    UPDATE public.gold_wallets SET balance = balance + v_request.price, updated_at = now() WHERE user_id = v_request.user_id;
    INSERT INTO public.gold_transactions (user_id, amount, transaction_type, details)
    VALUES (v_request.user_id, v_request.price, 'refund', jsonb_build_object('favour', v_request.favour_name));
  END IF;
END
$$;

-- ===================== HOUSE PROJECTS =====================
-- The pictures are assets/common-rooms/project-<id>.png, placed in pages/CommonRoomScene.jsx.
CREATE TABLE IF NOT EXISTS public.house_projects (
  id text PRIMARY KEY,
  name text NOT NULL,
  blurb text NOT NULL,
  cost integer NOT NULL CHECK (cost > 0),
  sort smallint NOT NULL DEFAULT 0
);
INSERT INTO public.house_projects (id, name, blurb, cost, sort) VALUES
  ('garden', 'A Window Garden', 'Pots of night-blooming flowers along the sill. Somebody will have to water them.', 150, 1),
  ('candles', 'Floating Candles', 'A drift of candles that never burns down, hung from nothing at all.', 300, 2),
  ('cat', 'A House Cat', 'It chose you. The gold is for the cushion, the fish and the paperwork.', 500, 3)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.house_project_gifts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id text NOT NULL REFERENCES public.house_projects(id) ON DELETE CASCADE,
  house text NOT NULL,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  player_name text NOT NULL,
  amount integer NOT NULL CHECK (amount > 0),
  given_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.campaign_house()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT NULLIF(lower(trim(p.house)), '') FROM public.profiles AS p WHERE p.id = auth.uid() $$;
REVOKE ALL ON FUNCTION public.campaign_house() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.campaign_house() TO authenticated;

ALTER TABLE public.house_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.house_project_gifts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.house_projects, public.house_project_gifts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.house_projects, public.house_project_gifts TO authenticated;
DROP POLICY IF EXISTS house_projects_read ON public.house_projects;
CREATE POLICY house_projects_read ON public.house_projects FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS house_project_gifts_read ON public.house_project_gifts;
CREATE POLICY house_project_gifts_read ON public.house_project_gifts FOR SELECT TO authenticated
  USING (house = (SELECT public.campaign_house()) OR (SELECT public.is_campaign_dm()));

-- Players visiting another house's common room see its finished projects, but not who gave what.
CREATE OR REPLACE FUNCTION public.finished_house_projects(p_house text)
RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(array_agg(p.id ORDER BY p.sort), '{}') FROM public.house_projects AS p
  WHERE p.cost <= (SELECT sum(g.amount) FROM public.house_project_gifts AS g WHERE g.project_id = p.id AND g.house = p_house)
$$;
REVOKE ALL ON FUNCTION public.finished_house_projects(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.finished_house_projects(text) TO authenticated;

-- Never takes more than the project still needs.
CREATE OR REPLACE FUNCTION public.give_to_house_project(p_project_id text, p_amount integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_house text := public.campaign_house();
  v_project public.house_projects;
  v_left integer;
  v_gift integer;
  v_balance integer;
BEGIN
  IF v_house IS NULL THEN RAISE EXCEPTION 'You need a house before you can give to its projects.'; END IF;
  -- The lock makes housemates giving at the same moment take turns.
  SELECT * INTO v_project FROM public.house_projects AS p WHERE p.id = p_project_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'That project could not be found.'; END IF;
  SELECT v_project.cost - COALESCE(sum(g.amount), 0) INTO v_left
  FROM public.house_project_gifts AS g WHERE g.project_id = v_project.id AND g.house = v_house;
  IF v_left <= 0 THEN RAISE EXCEPTION 'Your house has already finished this project.'; END IF;

  v_gift := LEAST(p_amount, v_left);
  v_balance := public.spend_gold(v_user, v_gift, jsonb_build_object('house_project', v_project.id));
  INSERT INTO public.house_project_gifts (project_id, house, user_id, player_name, amount)
  VALUES (v_project.id, v_house, v_user, public.campaign_player_name(v_user), v_gift);
  RETURN jsonb_build_object('balance', v_balance, 'given', v_gift, 'finished', v_gift = v_left);
END
$$;

-- ===================== TAVERN ROUNDS =====================
CREATE TABLE IF NOT EXISTS public.tavern_drinks (
  id text PRIMARY KEY,
  name text NOT NULL,
  price integer NOT NULL CHECK (price > 0),
  sort smallint NOT NULL DEFAULT 0
);
INSERT INTO public.tavern_drinks (id, name, price, sort) VALUES
  ('cider', 'Honeyed cider', 10, 1), ('wine', 'Elderflower wine', 20, 2), ('whisky', 'Dragonfire whisky', 35, 3)
ON CONFLICT (id) DO NOTHING;
ALTER TABLE public.tavern_drinks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.tavern_drinks FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.tavern_drinks TO authenticated;
DROP POLICY IF EXISTS tavern_drinks_read ON public.tavern_drinks;
CREATE POLICY tavern_drinks_read ON public.tavern_drinks FOR SELECT TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.buy_tavern_round(p_session_id text, p_drink_id text, p_toast text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_drink public.tavern_drinks;
  v_toast text := trim(regexp_replace(COALESCE(p_toast, ''), '\s+', ' ', 'g'));
  v_balance integer;
  v_message public.session_messages;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in before buying a round.'; END IF;
  SELECT * INTO v_drink FROM public.tavern_drinks AS d WHERE d.id = p_drink_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'The tavern does not serve that.'; END IF;
  IF char_length(v_toast) > 100 THEN RAISE EXCEPTION 'Keep the toast to 100 characters.'; END IF;
  IF NOT public.is_campaign_dm() AND NOT EXISTS (
    SELECT 1 FROM public.active_session AS a WHERE a.id = 1 AND a.is_open AND a.active_session_id::text = p_session_id
  ) THEN
    RAISE EXCEPTION 'This chat is locked.';
  END IF;

  v_balance := public.spend_gold(v_user, v_drink.price, jsonb_build_object('round', v_drink.id));
  IF EXISTS (
    SELECT 1 FROM public.gold_transactions AS t
    WHERE t.user_id = v_user AND t.details ? 'round' AND t.created_at > now() - interval '30 seconds' AND t.created_at < now()
  ) THEN
    RAISE EXCEPTION 'The barkeep is still pouring your last round. Try again in a moment.';
  END IF;

  -- dress_session_message copies this onto the message. It is cleared straight after.
  PERFORM set_config('nocturne.tavern_round', jsonb_build_object('drink', v_drink.id, 'name', v_drink.name)::text, true);
  INSERT INTO public.session_messages (session_id, sender_id, sender_name, content, is_whisper)
  VALUES (p_session_id, v_user,
    (SELECT CASE WHEN lower(trim(p.role)) = 'dm' THEN 'DM' ELSE split_part(p.email, '@', 1) END FROM public.profiles AS p WHERE p.id = v_user),
    COALESCE(NULLIF(v_toast, ''), 'To everyone here.'), false)
  RETURNING * INTO v_message;
  PERFORM set_config('nocturne.tavern_round', '', true);
  RETURN jsonb_build_object('balance', v_balance, 'message', to_jsonb(v_message));
END
$$;

-- ===================== POTION HINTS AND CLUES =====================
-- A hint is the riddle on a notebook page. A clue names one real ingredient.
CREATE OR REPLACE FUNCTION public.buy_potion_hint(p_page integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_potion public.potions;
  v_balance integer;
  v_new integer;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in before buying a hint.'; END IF;
  SELECT * INTO v_potion FROM public.potions AS p WHERE p.page = p_page;
  IF NOT FOUND THEN RAISE EXCEPTION 'That page is not in the notebook.'; END IF;
  IF EXISTS (SELECT 1 FROM public.potion_discoveries AS d WHERE d.user_id = v_user AND d.page = v_potion.page) THEN
    RAISE EXCEPTION 'You already know this recipe.';
  END IF;
  INSERT INTO public.potion_hints (user_id, page) VALUES (v_user, v_potion.page) ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS v_new = ROW_COUNT;
  IF v_new = 0 THEN RAISE EXCEPTION 'You already bought the hint for this page.'; END IF;
  v_balance := public.spend_gold(v_user, 10, jsonb_build_object('potion_hint', v_potion.page)); -- price shown in PotionBrewing.jsx
  RETURN jsonb_build_object('balance', v_balance, 'page', v_potion.page, 'hint', v_potion.hint);
END
$$;

CREATE TABLE IF NOT EXISTS public.potion_clues (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  page smallint NOT NULL REFERENCES public.potions(page) ON DELETE CASCADE,
  ingredient text NOT NULL,
  bought_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, page)
);
ALTER TABLE public.potion_clues ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.potion_clues FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.potion_clues TO authenticated;
DROP POLICY IF EXISTS potion_clues_read_own ON public.potion_clues;
CREATE POLICY potion_clues_read_own ON public.potion_clues FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.buy_potion_clue(p_page integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_potion public.potions;
  v_ingredient text;
  v_price integer;
  v_balance integer;
  v_new integer;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in before buying a clue.'; END IF;
  SELECT * INTO v_potion FROM public.potions AS p WHERE p.page = p_page;
  IF NOT FOUND THEN RAISE EXCEPTION 'That page is not in the notebook.'; END IF;
  IF EXISTS (SELECT 1 FROM public.potion_discoveries AS d WHERE d.user_id = v_user AND d.page = v_potion.page) THEN
    RAISE EXCEPTION 'You already know this recipe.';
  END IF;
  -- When a recipe uses two ingredients of one essence the buyer has good odds of finding them already, so
  -- the essence that appears once is the more useful thing to learn.
  SELECT i.id INTO v_ingredient FROM public.potion_ingredients AS i
  WHERE i.id = ANY (v_potion.ingredients)
  ORDER BY (SELECT count(*) FROM unnest(v_potion.essences) AS e WHERE e = i.essence), random() LIMIT 1;
  IF v_ingredient IS NULL THEN RAISE EXCEPTION 'Nobody knows anything about this one.'; END IF;

  INSERT INTO public.potion_clues (user_id, page, ingredient) VALUES (v_user, v_potion.page, v_ingredient) ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS v_new = ROW_COUNT;
  IF v_new = 0 THEN RAISE EXCEPTION 'You already bought the clue for this page.'; END IF;
  v_price := CASE v_potion.rarity WHEN 'common' THEN 10 WHEN 'uncommon' THEN 25 ELSE 50 END; -- shown in PotionBrewing.jsx
  v_balance := public.spend_gold(v_user, v_price, jsonb_build_object('potion_clue', v_potion.page));
  RETURN jsonb_build_object('balance', v_balance, 'page', v_potion.page, 'ingredient', v_ingredient);
END
$$;

REVOKE ALL ON FUNCTION public.get_market_stock(), public.buy_market_good(uuid), public.request_favour(text, text),
  public.resolve_favour(uuid, boolean, text), public.give_to_house_project(text, integer),
  public.buy_tavern_round(text, text, text), public.buy_potion_clue(integer), public.buy_potion_hint(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_market_stock(), public.buy_market_good(uuid), public.request_favour(text, text),
  public.resolve_favour(uuid, boolean, text), public.give_to_house_project(text, integer),
  public.buy_tavern_round(text, text, text), public.buy_potion_clue(integer), public.buy_potion_hint(integer) TO authenticated;

-- Lets open pages notice a new area, an answered favour or a housemate's gift straight away.
DO $$
DECLARE v_table text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN RETURN; END IF;
  FOREACH v_table IN ARRAY ARRAY['market_state', 'favour_requests', 'house_project_gifts'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = v_table
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_table);
    END IF;
  END LOOP;
END
$$;

NOTIFY pgrst, 'reload schema';
