-- The Potion Workshop, and the DM's long rest marker.
-- Run this in the Supabase SQL editor after supabase-house-games.sql, supabase-player-homebrew-inventory.sql
-- and supabase-editable-images.sql. Safe to run more than once: recipes and discoveries are kept,
-- and potions added since the last run join the end of the notebook.
--
-- This repository is public, so no recipe is written here. The first run picks each potion's exact
-- ingredients (from its essences), base, flame and ground ingredient at random, and players can never
-- read the table. To see the answers, open public.potions in the Supabase table editor. Names, effects
-- and values can be edited there too.

-- ===================== LONG RESTS =====================
-- One row per long rest. Anything limited to "once per long rest" stores current_long_rest() with each
-- use, so a new rest resets it without anything having to be cleared.
CREATE TABLE IF NOT EXISTS public.long_rests (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  declared_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  rested_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.long_rests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.long_rests FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.long_rests TO authenticated;
DROP POLICY IF EXISTS long_rests_read ON public.long_rests;
CREATE POLICY long_rests_read ON public.long_rests FOR SELECT TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.current_long_rest()
RETURNS bigint LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT COALESCE(max(id), 0) FROM public.long_rests $$;

CREATE OR REPLACE FUNCTION public.declare_long_rest()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_rest public.long_rests;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles AS p
    WHERE p.id = auth.uid() AND lower(trim(p.role)) = 'dm'
  ) THEN
    RAISE EXCEPTION 'Only the DM can declare a long rest.';
  END IF;
  INSERT INTO public.long_rests (declared_by) VALUES (auth.uid()) RETURNING * INTO v_rest;
  RETURN jsonb_build_object('id', v_rest.id, 'rested_at', v_rest.rested_at);
END
$$;

-- ===================== POTIONS =====================
CREATE TABLE IF NOT EXISTS public.potion_ingredients (
  id text PRIMARY KEY,
  essence text NOT NULL CHECK (essence IN ('ember', 'tide', 'gale', 'stone', 'dawn', 'dusk'))
);
-- per_day is how many of it each player gets every day. Change it here in the table to rebalance.
ALTER TABLE public.potion_ingredients
  ADD COLUMN IF NOT EXISTS rarity text CHECK (rarity IN ('common', 'uncommon', 'rare')),
  ADD COLUMN IF NOT EXISTS per_day smallint CHECK (per_day BETWEEN 0 AND 99);

CREATE TABLE IF NOT EXISTS public.potions (
  page smallint PRIMARY KEY,
  name text NOT NULL,
  rarity text NOT NULL CHECK (rarity IN ('common', 'uncommon', 'rare')),
  value text NOT NULL,
  effect text NOT NULL,
  hint text NOT NULL,
  essences text[] NOT NULL,
  ingredients text[] UNIQUE, -- always in alphabetical order
  image_url text
);
-- The method. Every potion also needs the right base liquid, the right flame, and one particular
-- ingredient ground in the mortar while the others go in whole.
ALTER TABLE public.potions
  ADD COLUMN IF NOT EXISTS base text CHECK (base IN ('water', 'wine', 'oil', 'spirits')),
  ADD COLUMN IF NOT EXISTS heat text CHECK (heat IN ('low', 'steady', 'high')),
  ADD COLUMN IF NOT EXISTS ground text,
  ADD COLUMN IF NOT EXISTS teaser text; -- what an undiscovered page says about the effect
-- Page 51 is a mystery, which is not one of the three usual rarities. An oddity has no exact recipe: it is
-- what comes of stirring well a mixture that is no recipe at all.
ALTER TABLE public.potions DROP CONSTRAINT IF EXISTS potions_rarity_check;
ALTER TABLE public.potions ADD CONSTRAINT potions_rarity_check CHECK (rarity IN ('common', 'uncommon', 'rare', 'mystery', 'oddity'));

CREATE TABLE IF NOT EXISTS public.potion_discoveries (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  page smallint NOT NULL REFERENCES public.potions(page) ON DELETE CASCADE,
  discovered_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, page)
);

-- Mixtures stirred well that turned out to be no recipe, so the workshop can warn before a player repeats one.
CREATE TABLE IF NOT EXISTS public.potion_failures (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  ingredients text[] NOT NULL,
  PRIMARY KEY (user_id, ingredients)
);

-- One row per failed try and page it was judged against: the page the player is working on, or any page
-- sharing at least two of its ingredients. What was right and wrong about it is worked out by
-- potion_verdict when the notebook is opened.
CREATE TABLE IF NOT EXISTS public.potion_notes (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  page smallint NOT NULL REFERENCES public.potions(page) ON DELETE CASCADE,
  base text NOT NULL,
  ingredients text[] NOT NULL,
  ground text NOT NULL,
  heat text NOT NULL,
  tried_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, page, ingredients, base, ground, heat)
);
DROP TABLE IF EXISTS public.potion_near_misses; -- an earlier draft
-- potion_trials was the first version of these notes. Its rows are moved over before it goes.
DO $$
BEGIN
  IF to_regclass('public.potion_trials') IS NOT NULL THEN
    EXECUTE 'INSERT INTO public.potion_notes (user_id, page, base, ingredients, ground, heat)
      SELECT t.user_id, p.page, t.base, t.ingredients, t.ground, t.heat
      FROM public.potion_trials AS t JOIN public.potions AS p ON p.ingredients = t.ingredients
      ON CONFLICT DO NOTHING';
    DROP TABLE public.potion_trials;
  END IF;
END
$$;

-- What each player has used of today's supplies. The third mistimed pour uses up one of each
-- ingredient in the cauldron at that moment; a discovery clears the count. The day changes at midnight UTC, the
-- same as the daily gold limit. A row from an earlier day counts as a fresh start.
CREATE TABLE IF NOT EXISTS public.potion_benches (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  day date NOT NULL,
  failed_tries smallint NOT NULL DEFAULT 0,
  used text[] NOT NULL DEFAULT '{}', -- no longer used
  spent jsonb NOT NULL DEFAULT '{}'::jsonb -- ingredient id to how many are gone today
);

-- Hints a player has paid for. They are sold by buy_potion_hint in supabase-gold-market.sql.
CREATE TABLE IF NOT EXISTS public.potion_hints (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  page smallint NOT NULL REFERENCES public.potions(page) ON DELETE CASCADE,
  bought_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, page)
);

-- Clues earned by trying: one ingredient still missing from a page, shown to the player only as its rarity
-- and the essences it might have. Common ones name the essence, which leaves two ingredients. The others
-- have only one ingredient per essence, so a false essence is named beside the true one.
CREATE TABLE IF NOT EXISTS public.potion_leads (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  page smallint NOT NULL REFERENCES public.potions(page) ON DELETE CASCADE,
  ingredient text NOT NULL,
  essences text[] NOT NULL,
  earned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, page, ingredient)
);

-- The right ingredients brewed the wrong way: the latest flawed version of each page a player has made.
CREATE TABLE IF NOT EXISTS public.potion_flaws (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  page smallint NOT NULL REFERENCES public.potions(page) ON DELETE CASCADE,
  flaws text[] NOT NULL, -- any of hot or cool, ground, base
  made_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, page)
);
-- The price of each flaw. A potion always has the same variant, its page number divided by six.
CREATE TABLE IF NOT EXISTS public.potion_caveats (
  flaw text NOT NULL CHECK (flaw IN ('hot', 'cool', 'ground', 'base')),
  variant smallint NOT NULL CHECK (variant BETWEEN 0 AND 5),
  caveat text NOT NULL,
  PRIMARY KEY (flaw, variant)
);
INSERT INTO public.potion_caveats (flaw, variant, caveat) VALUES
  ('hot', 0, 'Smoke comes out of your ears for 1 hour.'),
  ('hot', 1, 'Everything you eat tastes of burnt toast until your next long rest.'),
  ('hot', 2, 'Your eyebrows vanish. They grow back after a long rest, slightly uneven.'),
  ('hot', 3, 'You hiccup sparks for 10 minutes. They are harmless, but not quiet.'),
  ('hot', 4, 'Your footsteps leave scorch marks for 1 hour.'),
  ('hot', 5, 'You are far too warm for 8 hours, and tell everyone so.'),
  ('cool', 0, 'You have to chew it, which takes your whole next turn.'),
  ('cool', 1, 'Your teeth chatter for 10 minutes, so you cannot whisper.'),
  ('cool', 2, 'A lump of it stays in your throat, and you croak like a frog for 1 hour.'),
  ('cool', 3, 'Your nose turns blue until your next long rest.'),
  ('cool', 4, 'It snows on you, and only on you, for 10 minutes.'),
  ('cool', 5, 'It takes 1 minute to start working, and grumbles in your stomach until it does.'),
  ('ground', 0, 'Grit sticks in your teeth. For 10 minutes you can only say words of one syllable.'),
  ('ground', 1, 'A small leaf grows behind your ear and stays until your next long rest.'),
  ('ground', 2, 'You crunch when you move, and have Disadvantage on Dexterity (Stealth) checks for 1 hour.'),
  ('ground', 3, 'Your stomach recites the recipe out loud, once, at a moment the DM chooses.'),
  ('ground', 4, 'Your hair stands on end until your next long rest. No comb will help.'),
  ('ground', 5, 'You shed a trail of fine dust for 1 hour that anyone can follow.'),
  ('base', 0, 'You smell like a tavern floor for 8 hours.'),
  ('base', 1, 'Your tongue turns purple until your next long rest.'),
  ('base', 2, 'You slide a little on smooth floors for 10 minutes, usually towards the furniture.'),
  ('base', 3, 'For 1 hour you are certain that you can sing.'),
  ('base', 4, 'Animals avoid you for 1 hour. Geese do the opposite.'),
  ('base', 5, 'You slosh when you walk for 1 hour.')
ON CONFLICT DO NOTHING;

-- The primary key is what limits each player to one crafted potion per long rest.
CREATE TABLE IF NOT EXISTS public.potion_crafts (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rest_id bigint NOT NULL,
  page smallint NOT NULL REFERENCES public.potions(page) ON DELETE CASCADE,
  crafted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, rest_id)
);

-- No policies and no grants: these are only reachable through the functions below.
ALTER TABLE public.potion_ingredients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.potions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.potion_discoveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.potion_failures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.potion_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.potion_benches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.potion_hints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.potion_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.potion_flaws ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.potion_caveats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.potion_crafts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.potion_ingredients, public.potions, public.potion_discoveries,
  public.potion_failures, public.potion_notes, public.potion_benches,
  public.potion_hints, public.potion_leads, public.potion_crafts,
  public.potion_flaws, public.potion_caveats FROM PUBLIC, anon, authenticated;

-- Every essence has two common ingredients, one uncommon and one rare.
INSERT INTO public.potion_ingredients AS i (id, essence, rarity, per_day) VALUES
  ('emberroot', 'ember', 'common', 4), ('drake-pepper', 'ember', 'common', 4), ('salamander-ash', 'ember', 'uncommon', 3), ('phoenix-feather', 'ember', 'rare', 2),
  ('silver-kelp', 'tide', 'common', 4), ('brook-mint', 'tide', 'common', 4), ('moonpearl', 'tide', 'uncommon', 3), ('siren-tear', 'tide', 'rare', 2),
  ('cloudberry', 'gale', 'common', 4), ('thistledown', 'gale', 'common', 4), ('griffin-down', 'gale', 'uncommon', 3), ('stormglass', 'gale', 'rare', 2),
  ('ironcap', 'stone', 'common', 4), ('troll-moss', 'stone', 'common', 4), ('quartz-bloom', 'stone', 'uncommon', 3), ('basilisk-scale', 'stone', 'rare', 2),
  ('sunpetal', 'dawn', 'common', 4), ('lark-egg', 'dawn', 'common', 4), ('honey-amber', 'dawn', 'uncommon', 3), ('unicorn-hair', 'dawn', 'rare', 2),
  ('nightbell', 'dusk', 'common', 4), ('moth-wing', 'dusk', 'common', 4), ('raven-ink', 'dusk', 'uncommon', 3), ('ghost-orchid', 'dusk', 'rare', 2)
ON CONFLICT (id) DO UPDATE SET rarity = COALESCE(i.rarity, EXCLUDED.rarity), per_day = COALESCE(i.per_day, EXCLUDED.per_day);

-- The page a player is working on, and a try that could belong to several pages until they choose one.
-- Missing columns also mean the old, smaller supplies are still in place. Those are raised once, so that
-- later changes to per_day are kept.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'potion_benches' AND column_name = 'pending'
  ) THEN
    ALTER TABLE public.potion_benches
      ADD COLUMN pursuing smallint REFERENCES public.potions(page) ON DELETE SET NULL,
      ADD COLUMN pending jsonb;
    UPDATE public.potion_ingredients SET per_day = 3 WHERE rarity = 'uncommon' AND per_day = 2;
    UPDATE public.potion_ingredients SET per_day = 2 WHERE rarity = 'rare' AND per_day = 1;
  END IF;
END
$$;

-- Hints get vaguer with rarity: common ones give exact parts, uncommon ones only name the essences,
-- and rare ones name a single essence. Rare potions take four ingredients, the others three.
INSERT INTO public.potions (page, name, rarity, value, effect, hint, essences, image_url) VALUES
  (1, 'Potion of Healing', 'common', '50 gp', 'You regain 2d4 + 2 Hit Points.',
    'Two parts dawn, one part tide. Every healer learns this one first.', '{dawn,dawn,tide}', 'assets/potions/healing.svg'),
  (2, 'Potion of Climbing', 'common', '50 gp', 'For 1 hour you have a Climb Speed equal to your Speed, and Advantage on Strength (Athletics) checks made to climb.',
    'Two parts stone, one part gale. The cliff wants to hold you.', '{stone,stone,gale}', 'assets/potions/climbing.svg'),
  (3, 'Candlelight Cordial', 'common', '25 gp', 'For 1 hour you shed bright light in a 20-foot radius and dim light for 20 feet beyond that. You can end it early.',
    'Two parts dawn, one part ember. Leave the lantern at home.', '{dawn,dawn,ember}', 'assets/potions/candlelight.svg'),
  (4, 'Feather Fizz', 'common', '50 gp', 'For 10 minutes you fall at 60 feet per round and take no damage from falling.',
    'Two parts gale, one part dawn. The ground can wait.', '{gale,gale,dawn}', 'assets/potions/feather.svg'),
  (5, 'Scholar''s Tonic', 'common', '25 gp', 'You have Advantage on the next Intelligence check you make within 1 hour.',
    'One part dawn, one part stone, one part tide. Popular the night before exams.', '{dawn,stone,tide}', 'assets/potions/scholar.svg'),
  (6, 'Hearthwarmer', 'common', '25 gp', 'For 8 hours you are comfortable in freezing weather and automatically succeed on saving throws against extreme cold.',
    'Two parts ember, one part stone. A fireplace you can swallow.', '{ember,ember,stone}', 'assets/potions/hearth.svg'),
  (7, 'Whisperwater', 'common', '25 gp', 'For 10 minutes, when you whisper you can choose one creature you can see within 60 feet. Only that creature hears you.',
    'One part dusk, one part gale, one part tide. Secrets travel well.', '{dusk,gale,tide}', 'assets/potions/whisper.svg'),
  (8, 'Sweet Dreams Nightcap', 'common', '25 gp', 'Drink before a Long Rest. Nothing can enter or read your dreams during it, and you gain 1d4 Temporary Hit Points when you wake.',
    'Two parts dusk, one part dawn. Sleep first, then morning.', '{dusk,dusk,dawn}', 'assets/potions/nightcap.svg'),
  (9, 'Potion of Greater Healing', 'uncommon', '150 gp', 'You regain 4d4 + 4 Hit Points.',
    'Dawn again, but this time give it stone to stand on.', '{dawn,dawn,stone}', 'assets/potions/greater-healing.svg'),
  (10, 'Potion of Animal Friendship', 'uncommon', '200 gp', 'For 1 hour you can cast Animal Friendship at will (save DC 13).',
    'Stone, gale and dawn: burrow, branch and birdsong.', '{stone,gale,dawn}', 'assets/potions/animal.svg'),
  (11, 'Potion of Fire Breath', 'uncommon', '150 gp', 'As a Bonus Action, breathe fire at a target within 30 feet. It makes a DC 13 Dexterity save, taking 4d6 Fire damage on a failure or half on a success. Ends after three breaths or 1 hour.',
    'Ember, with gale to carry it. Do not brew near curtains.', '{ember,ember,gale}', 'assets/potions/fire-breath.svg'),
  (12, 'Potion of Growth', 'uncommon', '250 gp', 'You gain the enlarge effect of Enlarge/Reduce for 1d4 hours, with no Concentration needed.',
    'Stone, and the ember that wakes it. Mind the ceiling.', '{stone,stone,ember}', 'assets/potions/growth.svg'),
  (13, 'Potion of Hill Giant Strength', 'uncommon', '200 gp', 'Your Strength score becomes 21 for 1 hour. It has no effect if your Strength is already that high.',
    'Stone, warmed by dawn. The hills have arms.', '{stone,stone,dawn}', 'assets/potions/giant.svg'),
  (14, 'Potion of Resistance', 'uncommon', '300 gp', 'You have Resistance to one damage type for 1 hour. The DM chooses the type or rolls for it.',
    'Ember, tide and stone. What cannot agree will shield you from itself.', '{ember,tide,stone}', 'assets/potions/resistance.svg'),
  (15, 'Potion of Water Breathing', 'uncommon', '180 gp', 'You can breathe underwater for 24 hours.',
    'Tide and gale, until the one forgets it is not the other.', '{tide,tide,gale}', 'assets/potions/water-breathing.svg'),
  (16, 'Potion of Pugilism', 'uncommon', '200 gp', 'For 10 minutes your Unarmed Strikes deal an extra 1d6 Force damage.',
    'Ember, stone and gale: temper, knuckle and swing.', '{ember,stone,gale}', 'assets/potions/pugilism.svg'),
  (17, 'Potion of Poison', 'uncommon', '100 gp', 'Looks and smells like a healing potion. Whoever drinks it takes 4d6 Poison damage and makes a DC 13 Constitution save or is Poisoned for 24 hours.',
    'Dusk and tide. It looks like kindness. Label it.', '{dusk,dusk,tide}', 'assets/potions/poison.svg'),
  (18, 'Oil of Slipperiness', 'uncommon', '400 gp', 'Coat yourself to gain the effect of Freedom of Movement for 8 hours, or pour it out to cover a 10-foot square as the Grease spell for 8 hours.',
    'Tide over stone, the way rivers win.', '{tide,tide,stone}', 'assets/potions/slipperiness.svg'),
  (19, 'Potion of Heroism', 'rare', '400 gp', 'For 1 hour you have 10 Temporary Hit Points and are under the effect of Bless, with no Concentration needed.',
    'There is dawn in it. The rest is whatever makes your heart beat faster.', '{dawn,ember,ember,gale}', 'assets/potions/heroism.svg'),
  (20, 'Potion of Invisibility', 'rare', '500 gp', 'You have the Invisible condition for 1 hour. It ends early if you attack, deal damage or cast a spell.',
    'Mostly dusk. You will not see the other part.', '{dusk,dusk,dusk,gale}', 'assets/potions/invisibility.svg'),
  (21, 'Potion of Mind Reading', 'rare', '500 gp', 'You gain the effect of Detect Thoughts (save DC 13) for 10 minutes, with no Concentration needed.',
    'Tide, because thoughts run deep. What lies above it, and what lies below?', '{tide,tide,dusk,dawn}', 'assets/potions/mind-reading.svg'),
  (22, 'Potion of Gaseous Form', 'rare', '400 gp', 'You gain the effect of Gaseous Form for 1 hour, with no Concentration needed. You can end it as a Bonus Action.',
    'Gale, and something willing to become cloud.', '{gale,gale,tide,tide}', 'assets/potions/gaseous.svg'),
  (23, 'Potion of Diminution', 'rare', '300 gp', 'You gain the reduce effect of Enlarge/Reduce for 1d4 hours, with no Concentration needed.',
    'Stone, worn down until it fits in a pocket. But worn down by what?', '{dusk,dusk,stone,tide}', 'assets/potions/diminution.svg'),
  (24, 'Potion of Clairvoyance', 'rare', '600 gp', 'You gain the effect of Clairvoyance for 10 minutes, with no Concentration needed.',
    'Gale goes everywhere. Give it eyes for every hour of the day.', '{gale,gale,dusk,dawn}', 'assets/potions/clairvoyance.svg'),
  (25, 'Prismatic Hair Rinse', 'common', '25 gp', 'Your hair, fur or feathers turn any colours and pattern you choose for 7 days. Purely cosmetic.',
    'Two parts dawn, one part gale. Sunrise, shaken through the ends.', '{dawn,dawn,gale}', 'assets/potions/hair-rinse.svg'),
  (26, 'Mood-Eye Drops', 'common', '25 gp', 'For 24 hours your eyes change colour with your true mood. You cannot control it, and your friends will learn the code. Purely cosmetic.',
    'Two parts dawn, one part dusk. The eyes open before the mouth does.', '{dawn,dawn,dusk}', 'assets/potions/mood-eye.svg'),
  (27, 'Sparkbreath Soda', 'common', '25 gp', 'For 1 hour every breath you let out becomes a small animal made of harmless coloured sparks. Purely cosmetic.',
    'Two parts gale, one part ember. Do not hiccup indoors.', '{gale,gale,ember}', 'assets/potions/sparkbreath.svg'),
  (28, 'Flowercrown Nectar', 'common', '25 gp', 'Flowers of your choice grow from your hair, beard or horns and bloom for 3 days. They droop when you are sad. Purely cosmetic.',
    'Two parts stone, one part tide. Good soil, well watered.', '{stone,stone,tide}', 'assets/potions/flowercrown.svg'),
  (29, 'Shadow-Puppet Draught', 'common', '25 gp', 'For 1 hour your shadow ignores you and acts out whatever you are really thinking. Purely cosmetic.',
    'Two parts stone, one part dusk. Everything solid casts one.', '{stone,stone,dusk}', 'assets/potions/shadow-puppet.svg'),
  (30, 'Wandering Ink', 'common', '50 gp', 'A glowing tattoo of your design appears on your skin and roams wherever it likes. It stays until you tell it to leave. Purely cosmetic.',
    'Two parts tide, one part ember. A drawing that will not dry.', '{tide,tide,ember}', 'assets/potions/wandering-ink.svg'),
  (31, 'Selkie Shimmer', 'common', '25 gp', 'For 24 hours your skin shines with pearly scales, and you leave wet footprints wherever you walk. Purely cosmetic.',
    'Two parts tide, one part dawn. First light on the water.', '{tide,tide,dawn}', 'assets/potions/selkie-shimmer.svg'),
  (32, 'Pocket Weather', 'common', '25 gp', 'For 8 hours a hat-sized patch of weather floats above your head. You choose sun, snow, rain or a very small thunderstorm. It gets nothing else wet. Purely cosmetic.',
    'One part tide, one part gale, one part dawn. Forecast: yours.', '{tide,gale,dawn}', 'assets/potions/pocket-weather.svg'),
  (33, 'Soundtrack Syrup', 'common', '25 gp', 'For 1 hour faint music follows you and matches whatever you are doing. Anyone within 30 feet can hear it, so you have Disadvantage on Dexterity (Stealth) checks.',
    'One part ember, one part tide, one part gale. Drums, strings and woodwind.', '{ember,tide,gale}', 'assets/potions/soundtrack.svg'),
  (34, 'Toadspeaker''s Tisane', 'common', '25 gp', 'For 1 hour you can talk with frogs, toads, newts and salamanders. They notice more than people expect, but mostly want to discuss rain.',
    'Two parts tide, one part dusk. Ponds are chattiest at night.', '{tide,tide,dusk}', 'assets/potions/toadspeaker.svg'),
  (35, 'Cartographer''s Cordial', 'common', '50 gp', 'For 8 hours you always know which way is north and can draw a perfect map of every place you have walked in the last day.',
    'Two parts gale, one part stone. See it from above, then walk it.', '{gale,gale,stone}', 'assets/potions/cartographer.svg'),
  (36, 'Phantom Plumage', 'uncommon', '100 gp', 'For 8 hours you have large illusory wings of any kind you like. They move with your feelings, pass through objects and cannot fly. Purely cosmetic.',
    'Ember, dawn and dusk: the colours of a sky with something crossing it.', '{ember,dawn,dusk}', 'assets/potions/phantom-plumage.svg'),
  (37, 'Old-Timer''s Tonic', 'uncommon', '75 gp', 'For 24 hours you look and sound the way you will at the end of a long and happy life. Your body works as it always has. Purely cosmetic.',
    'Ember, stone and dawn. Warm bones, and one more morning.', '{ember,stone,dawn}', 'assets/potions/old-timer.svg'),
  (38, 'Swapwater', 'uncommon', '100 gp', 'Two creatures share the bottle and swap voices for 1 hour. Purely cosmetic.',
    'Ember, tide and dusk. Two that should never trade places, and the dark to do it in.', '{ember,tide,dusk}', 'assets/potions/swapwater.svg'),
  (39, 'Potion of Polite Doors', 'uncommon', '150 gp', 'Within 1 hour, the next nonmagical door you knock on unlocks and opens if you say please. It will tell the next person who asks nicely that you came through.',
    'Stone, dawn and dusk. A door has two sides and a frame.', '{stone,dawn,dusk}', 'assets/potions/polite-doors.svg'),
  (40, 'Bottled Yesterday', 'uncommon', '100 gp', 'Everything nonmagical that you are wearing or carrying returns to the condition it was in 24 hours ago: clean, dry and unbroken. Used-up items do not come back.',
    'Ember, with dawn to turn it back.', '{ember,ember,dawn}', 'assets/potions/yesterday.svg'),
  (41, 'Tomorrow''s Hangover', 'uncommon', '150 gp', 'For 1 hour you ignore the effects of Exhaustion and of the Poisoned condition. When the hour ends, you gain 1 Exhaustion level.',
    'Ember, and the tide that comes to collect.', '{ember,ember,tide}', 'assets/potions/hangover.svg'),
  (42, 'Upside-Down Ale', 'uncommon', '200 gp', 'For 1 minute your down is up. You can walk on ceilings, and anything you let go of falls the normal way. Be somewhere sensible when it ends.',
    'Tide, gale and stone: sea, sky and ground, poured in the wrong order.', '{tide,gale,stone}', 'assets/potions/upside-down.svg'),
  (43, 'Lodestone Liqueur', 'uncommon', '150 gp', 'For 1 hour loose metal objects of 1 pound or less within 10 feet fly to you and stick. You cannot be disarmed of a metal weapon, and you have Disadvantage on Dexterity (Stealth) checks.',
    'Ember, stone and dusk. Forge it, then let it pull.', '{ember,stone,dusk}', 'assets/potions/lodestone.svg'),
  (44, 'Potion of the Unfinished Sentence', 'uncommon', '200 gp', 'Once within the next 8 hours, when a creature you can hear stops itself mid-sentence, you know exactly how the sentence would have ended.',
    'Gale, and the dusk that falls before it has finished.', '{gale,gale,dusk}', 'assets/potions/unfinished.svg'),
  (45, 'Elixir of Paper Skin', 'rare', '400 gp', 'For 10 minutes you are as flat as paper. You can slip through gaps 1 inch wide and cannot be seen edge-on, but you have Vulnerability to Fire and Slashing damage.',
    'It begins as stone. Press harder. What is left when the weight is gone?', '{stone,stone,gale,dusk}', 'assets/potions/paper-skin.svg'),
  (46, 'Potion of the Detachable Shadow', 'rare', '500 gp', 'For 10 minutes your shadow can leave you and slip along surfaces up to 120 feet away. You see and hear through it. It cannot touch anything, and bright magical light sends it back.',
    'Mostly dusk. But no shadow ever stood without a light behind it.', '{dusk,dusk,dusk,ember}', 'assets/potions/detachable-shadow.svg'),
  (47, 'Stone''s Testimony', 'rare', '400 gp', 'Ask one stone, wall or statue up to three questions about what has happened near it. It answers truthfully in single words and takes everything literally.',
    'Stone remembers. Something has to loosen its tongue, and something has to hide the witness.', '{stone,stone,tide,dusk}', 'assets/potions/testimony.svg'),
  (48, 'Nine-Tenths Tonic', 'rare', '500 gp', 'Once within the next 8 hours, when you would drop to 0 Hit Points, you drop to 1 instead, land on your feet and cough up a hairball. Until your next long rest, cats treat you as one of their own.',
    'Ember keeps the hearth. Who sleeps beside it, and wakes when you do not?', '{ember,ember,dusk,dusk}', 'assets/potions/nine-tenths.svg'),
  (49, 'Alchemist''s Surprise', 'rare', '300 gp', 'Roll a d20 when you drink. It works as the potion on that page of the potion-notebook, whether or not you have discovered it.',
    'Gale, shaken with things that should not be shaken. Nobody wrote down which.', '{gale,ember,dusk,tide}', 'assets/potions/surprise.svg'),
  (50, 'Potion of Secondhand Memory', 'rare', '500 gp', 'Touch one object within 1 minute of drinking. You live through the last important minute it was part of, as whoever was holding it.',
    'Dawn, for what comes back to you. The rest is what burns and what drowns.', '{dawn,dawn,ember,tide}', 'assets/potions/secondhand.svg'),
  -- Its essences stay empty here and are filled in with its ingredients further down.
  (51, 'The Potion That Drinks You', 'mystery', 'Priceless', 'Uncork it and it drinks you. For 1 hour you are the liquid in the bottle, with your face floating in it. You can see, hear and speak, and nothing can harm you while the glass is whole. If someone drinks you, you ride along behind their eyes for the rest of the hour and may say one sentence with their mouth. When the hour ends or the bottle breaks, you are standing beside it, dry, and holding a small object that nobody recognises. The DM knows what it is.',
    'Six things on the shelf are the rarest of their kind. Four of them made a pact. Nothing common was invited.', '{}', 'assets/potions/drinks-you.svg')
ON CONFLICT (page) DO NOTHING;

-- Happy accidents. Their essences say which mixtures make them: three different ones, or the one there is
-- most of. 'pairs' is two of one and two of another, and 'medley' is four different ones.
DO $$
BEGIN
  -- Mixtures that made nothing before can make one of these now, so they may be tried again.
  IF NOT EXISTS (SELECT 1 FROM public.potions WHERE rarity = 'oddity') THEN DELETE FROM public.potion_failures; END IF;
END
$$;
INSERT INTO public.potions (page, name, rarity, value, effect, hint, essences, image_url) VALUES
  (52, 'Mostly Fire', 'oddity', '10 gp', 'For 1 hour you can light a candle, pipe or lamp by pointing at it. You cannot choose not to: if it would light and you point at it, it does.',
    '', '{ember}', 'assets/potions/mostly-fire.svg'),
  (53, 'Mostly Damp', 'oddity', '10 gp', 'For 8 hours water will not touch you. This includes any water you are trying to drink.',
    '', '{tide}', 'assets/potions/mostly-damp.svg'),
  (54, 'Mostly Air', 'oddity', '10 gp', 'For 1 hour you weigh half as much as usual. A strong wind counts as Difficult Terrain, and people keep offering to hold your sleeve.',
    '', '{gale}', 'assets/potions/mostly-air.svg'),
  (55, 'Mostly Gravel', 'oddity', '10 gp', 'For 1 minute you have Resistance to Bludgeoning damage and a Speed of 10 feet. You crunch.',
    '', '{stone}', 'assets/potions/mostly-gravel.svg'),
  (56, 'Mostly Morning', 'oddity', '10 gp', 'For 8 hours you feel wide awake. So does everybody who can hear you, because you will not stop humming. It does not replace a rest.',
    '', '{dawn}', 'assets/potions/mostly-morning.svg'),
  (57, 'Mostly Midnight', 'oddity', '10 gp', 'For 1 hour you have Darkvision with a range of 60 feet. Bright light makes you sneeze.',
    '', '{dusk}', 'assets/potions/mostly-midnight.svg'),
  (58, 'Argument in a Bottle', 'oddity', '10 gp', 'For 10 minutes you hear both sides of every question and have Advantage on Wisdom (Insight) checks. You also argue both sides, out loud, with yourself.',
    '', '{pairs}', 'assets/potions/argument.svg'),
  (59, 'Everything Soup', 'oddity', '10 gp', 'You need no food for 24 hours. Once an hour you announce, without meaning to, what you would like for pudding.',
    '', '{medley}', 'assets/potions/everything-soup.svg'),
  (60, 'Kettle Breath', 'oddity', '10 gp', 'For 10 minutes you can breathe out enough steam to fog a 5-foot cube. You whistle first, every time.',
    '', '{ember,gale,tide}', 'assets/potions/kettle-breath.svg'),
  (61, 'Bathhouse Brick', 'oddity', '10 gp', 'For 8 hours nobody within 10 feet of you feels the cold. Moss starts to grow on you. It brushes off, mostly.',
    '', '{ember,stone,tide}', 'assets/potions/bathhouse-brick.svg'),
  (62, 'Sunburnt Tea', 'oddity', '10 gp', 'For 8 hours you are warm, dry and faintly pink, as if you had spent the day at the beach. Gulls follow you.',
    '', '{dawn,ember,tide}', 'assets/potions/sunburnt-tea.svg'),
  (63, 'Smugglers Cough', 'oddity', '10 gp', 'For 1 hour only the creature you are looking at can make out your words. Everyone else hears you cough, and some will offer a remedy.',
    '', '{dusk,ember,tide}', 'assets/potions/smugglers-cough.svg'),
  (64, 'Chimney Cordial', 'oddity', '10 gp', 'For 1 hour you can climb the inside of anything narrower than 5 feet as easily as a ladder. You always come out covered in soot, even if there was none.',
    '', '{ember,gale,stone}', 'assets/potions/chimney-cordial.svg'),
  (65, 'Firework Flu', 'oddity', '10 gp', 'For 10 minutes every sneeze launches a harmless firework that can be seen for a mile. You do not decide when you sneeze.',
    '', '{dawn,ember,gale}', 'assets/potions/firework-flu.svg'),
  (66, 'Bonfire Gossip', 'oddity', '10 gp', 'For 1 hour the ashes of any fire will tell you what was last burned there. They exaggerate.',
    '', '{dusk,ember,gale}', 'assets/potions/bonfire-gossip.svg'),
  (67, 'Bakers Regret', 'oddity', '10 gp', 'For 1 hour your hands are as hot as an oven stone. You can bake bread on them. Nobody should shake them.',
    '', '{dawn,ember,stone}', 'assets/potions/bakers-regret.svg'),
  (68, 'Forge-Sleepers Dram', 'oddity', '10 gp', 'Within the next hour you can fall asleep anywhere, however loud it is. You snore like a bellows, so nobody else can.',
    '', '{dusk,ember,stone}', 'assets/potions/forge-sleeper.svg'),
  (69, 'Moths Ambition', 'oddity', '10 gp', 'For 1 hour you always know the way to the nearest open flame. You would very much like to go and look at it.',
    '', '{dawn,dusk,ember}', 'assets/potions/moths-ambition.svg'),
  (70, 'Cliffside Murmur', 'oddity', '10 gp', 'For 1 hour you hear the sea in anything you hold to your ear. Once, it answers a yes-or-no question about tomorrows weather. It sulks if you ask about anything else.',
    '', '{gale,stone,tide}', 'assets/potions/cliffside-murmur.svg'),
  (71, 'Rainbow Residue', 'oddity', '10 gp', 'For 8 hours a small rainbow hangs over you. Its end points to the nearest coin, which is usually in your own pocket.',
    '', '{dawn,gale,tide}', 'assets/potions/rainbow-residue.svg'),
  (72, 'Fog with Opinions', 'oddity', '10 gp', 'For 1 hour a patch of fog the size of a cat follows you. It will hide one small object for you, and returns it before it leaves, but not a moment sooner than it likes.',
    '', '{dusk,gale,tide}', 'assets/potions/fog-opinions.svg'),
  (73, 'Garden Variety', 'oddity', '10 gp', 'The next plant you touch within 1 hour bursts into bloom, whatever the season. It considers you its parent.',
    '', '{dawn,stone,tide}', 'assets/potions/garden-variety.svg'),
  (74, 'Well-Wishers Water', 'oddity', '10 gp', 'Within 1 hour, one sentence you whisper into a well is heard by somebody drinking elsewhere. You do not choose who, and they will not know it was you.',
    '', '{dusk,stone,tide}', 'assets/potions/well-wisher.svg'),
  (75, 'Borrowed Reflection', 'oddity', '10 gp', 'For 1 hour your reflection runs a minute late. Good for seeing who was standing behind you. Useless for shaving.',
    '', '{dawn,dusk,tide}', 'assets/potions/borrowed-reflection.svg'),
  (76, 'Weathercock Wine', 'oddity', '10 gp', 'For 8 hours you always know which way the wind is blowing, because you turn to face it whenever you stop paying attention.',
    '', '{dawn,gale,stone}', 'assets/potions/weathercock-wine.svg'),
  (77, 'Echo Deposit', 'oddity', '10 gp', 'The next sentence you say within 1 hour makes no sound. It comes out 10 minutes later from wherever you are standing, rather loudly.',
    '', '{dusk,gale,stone}', 'assets/potions/echo-deposit.svg'),
  (78, 'Almost Levitation', 'oddity', '10 gp', 'For 10 minutes you float exactly one inch off the ground and leave no footprints. Stairs are a problem.',
    '', '{dawn,dusk,gale}', 'assets/potions/almost-levitation.svg'),
  (79, 'Sundials Complaint', 'oddity', '10 gp', 'For 24 hours you always know the exact time. On the hour, you say it out loud, along with how late everyone is.',
    '', '{dawn,dusk,stone}', 'assets/potions/sundials-complaint.svg')
ON CONFLICT (page) DO NOTHING;

-- A slight hint at the effect, never at the recipe. Edit them in the table; your changes are kept.
UPDATE public.potions AS p SET teaser = t.teaser
FROM (VALUES
  (1, 'It smells of clean bandages.'),
  (2, 'My palms feel sticky just from holding the bottle.'),
  (3, 'The cork glows faintly at the edges.'),
  (4, 'The bottle weighs less than it should.'),
  (5, 'I remembered where I left my keys after one sniff.'),
  (6, 'The glass is always warm, even outdoors.'),
  (7, 'It goes quiet when someone else walks in.'),
  (8, 'I yawned twice while writing this.'),
  (9, 'It smells of clean bandages, and a great many of them.'),
  (10, 'The neighbour''s dog will not leave me alone since I opened it.'),
  (11, 'Keep it away from paper.'),
  (12, 'The label seems bigger every time I look at it.'),
  (13, 'I crushed the spoon while stirring it.'),
  (14, 'It shrugs off heat, cold and one accidental hammer.'),
  (15, 'Bubbles rise from it even with the cork in.'),
  (16, 'My knuckles itch.'),
  (17, 'It looks trustworthy. I do not trust it.'),
  (18, 'I have dropped it six times. It keeps getting away.'),
  (19, 'I feel like making a speech.'),
  (20, 'I keep losing the bottle on an empty table.'),
  (21, 'It seemed to know what I was about to write.'),
  (22, 'Half of it drifted off before I found the cork.'),
  (23, 'There was more of it this morning, or the bottle was bigger.'),
  (24, 'In its surface I can see a room that is not this one.'),
  (25, 'One drop on my sleeve changed its colour three times.'),
  (26, 'It looks different when I am cross.'),
  (27, 'It crackles when I breathe near it.'),
  (28, 'The cork has sprouted.'),
  (29, 'The shadow of the bottle waved at me.'),
  (30, 'The label has been redrawn, and not by me.'),
  (31, 'It shines like the inside of a shell.'),
  (32, 'It is raining, but only on this shelf.'),
  (33, 'I could swear it is humming my song.'),
  (34, 'Something in the pond answered when I uncorked it.'),
  (35, 'The bottle always rolls to a stop pointing the same way.'),
  (36, 'I feel a draught at my back, as if something had opened there.'),
  (37, 'It tastes older than it is.'),
  (38, 'I read this page aloud and it did not sound like me.'),
  (39, 'The cupboard let me in before I touched the handle.'),
  (40, 'The bottle cracked yesterday. Today it has not.'),
  (41, 'I feel wonderful. I suspect I will pay for it.'),
  (42, 'The sediment has settled at the top.'),
  (43, 'All my pins have gone missing. They are on the bottle.'),
  (44, 'It makes me want to finish what other people...'),
  (45, 'From the side, I cannot see the bottle at all.'),
  (46, 'I moved the lamp. The shadow stayed where it was.'),
  (47, 'The doorstep sighed when I spilled some on it.'),
  (48, 'It landed upright when it fell. Every time.'),
  (49, 'I cannot say what it does. It was something else an hour ago.'),
  (50, 'Holding it, I missed someone I have never met.'),
  (51, 'I did not write this page. The bottle is a little fuller every time I look away, and I am a little thirstier.')
) AS t(page, teaser)
WHERE p.page = t.page AND p.teaser IS NULL;

-- Restores the apostrophes an earlier draft of this file left out.
UPDATE public.potions AS p SET name = fix.name
FROM (VALUES
  (34, 'Toadspeakers Tisane', 'Toadspeaker''s Tisane'),
  (35, 'Cartographers Cordial', 'Cartographer''s Cordial'),
  (37, 'Old-Timers Tonic', 'Old-Timer''s Tonic'),
  (41, 'Tomorrows Hangover', 'Tomorrow''s Hangover'),
  (47, 'Stones Testimony', 'Stone''s Testimony'),
  (49, 'Alchemists Surprise', 'Alchemist''s Surprise')
) AS fix(page, draft, name)
WHERE p.page = fix.page AND p.name = fix.draft;

-- Common potions take three common ingredients. Uncommon ones swap one of those for an uncommon
-- ingredient. Rare ones take four: two common, one uncommon and one rare. The mystery takes four rare ones.
-- Recipes from earlier versions that do not fit this are cleared here and chosen again below, unless
-- somebody has already discovered them or bought a clue.
DO $$
DECLARE
  v_known smallint[];
  v_clued smallint[] := '{}';
BEGIN
  SELECT COALESCE(array_agg(d.page), '{}') INTO v_known FROM public.potion_discoveries AS d;
  IF to_regclass('public.potion_clues') IS NOT NULL THEN
    EXECUTE 'SELECT COALESCE(array_agg(page), ''{}'') FROM public.potion_clues' INTO v_clued;
  END IF;
  v_known := v_known || v_clued;

  UPDATE public.potions AS p SET essences = fix.essences
  FROM (VALUES
    (19, '{dawn,ember,ember,gale}'::text[]),
    (20, '{dusk,dusk,dusk,gale}'::text[]),
    (21, '{tide,tide,dusk,dawn}'::text[]),
    (22, '{gale,gale,tide,tide}'::text[]),
    (23, '{dusk,dusk,stone,tide}'::text[]),
    (24, '{gale,gale,dusk,dawn}'::text[]),
    (45, '{stone,stone,gale,dusk}'::text[]),
    (46, '{dusk,dusk,dusk,ember}'::text[]),
    (47, '{stone,stone,tide,dusk}'::text[]),
    (48, '{ember,ember,dusk,dusk}'::text[]),
    (49, '{gale,ember,dusk,tide}'::text[]),
    (50, '{dawn,dawn,ember,tide}'::text[])
  ) AS fix(page, essences)
  WHERE p.page = fix.page AND cardinality(p.essences) = 3 AND p.page <> ALL (v_known);

  UPDATE public.potions AS p SET ingredients = NULL, ground = NULL
  WHERE p.ingredients IS NOT NULL AND p.rarity <> 'mystery' AND p.page <> ALL (v_known) AND (
    SELECT count(*) <> cardinality(p.essences)
      OR count(*) FILTER (WHERE i.rarity = 'uncommon') <> CASE p.rarity WHEN 'common' THEN 0 ELSE 1 END
      OR count(*) FILTER (WHERE i.rarity = 'rare') <> CASE p.rarity WHEN 'rare' THEN 1 ELSE 0 END
    FROM public.potion_ingredients AS i WHERE i.id = ANY (p.ingredients)
  );
  -- What made nothing before might make something now.
  IF FOUND THEN DELETE FROM public.potion_failures; END IF;
  DELETE FROM public.potion_notes AS n USING public.potions AS p WHERE p.page = n.page AND p.ingredients IS NULL;
  DELETE FROM public.potion_leads AS l USING public.potions AS p WHERE p.page = l.page AND p.ingredients IS NULL;
END
$$;

-- Choose the real ingredients, once. No two potions share the same essences, so recipes cannot clash.
UPDATE public.potions AS p
SET ingredients = (
  SELECT array_remove(ARRAY[a.id, b.id, c.id, d.id], NULL)
  FROM public.potion_ingredients AS a
  JOIN public.potion_ingredients AS b ON b.id > a.id AND b.essence = ANY (p.essences)
  JOIN public.potion_ingredients AS c ON c.id > b.id AND c.essence = ANY (p.essences)
  LEFT JOIN public.potion_ingredients AS d
    ON cardinality(p.essences) = 4 AND d.id > c.id AND d.essence = ANY (p.essences)
  CROSS JOIN LATERAL (
    SELECT count(*) FILTER (WHERE r = 'uncommon') AS uncommon, count(*) FILTER (WHERE r = 'rare') AS rare
    FROM unnest(ARRAY[a.rarity, b.rarity, c.rarity, d.rarity]) AS r
  ) AS mix
  WHERE a.essence = ANY (p.essences)
    AND mix.uncommon = CASE p.rarity WHEN 'common' THEN 0 ELSE 1 END
    AND mix.rare = CASE p.rarity WHEN 'rare' THEN 1 ELSE 0 END
    AND (SELECT array_agg(e ORDER BY e) FROM unnest(array_remove(ARRAY[a.essence, b.essence, c.essence, d.essence], NULL)) AS e)
      = (SELECT array_agg(e ORDER BY e) FROM unnest(p.essences) AS e)
  ORDER BY random() LIMIT 1
)
WHERE p.ingredients IS NULL AND p.rarity NOT IN ('mystery', 'oddity');

-- The mystery is any four of the six rare ingredients. No other potion uses more than one.
WITH picked AS (
  SELECT array_agg(r.id ORDER BY r.id) AS ingredients, array_agg(r.essence ORDER BY r.id) AS essences
  FROM (SELECT i.id, i.essence FROM public.potion_ingredients AS i WHERE i.rarity = 'rare' ORDER BY random() LIMIT 4) AS r
)
UPDATE public.potions AS p SET ingredients = picked.ingredients, essences = picked.essences
FROM picked WHERE p.ingredients IS NULL AND p.rarity = 'mystery';

UPDATE public.potions SET heat = (ARRAY['low', 'steady', 'high'])[1 + floor(random() * 3)::integer]
WHERE heat IS NULL AND rarity <> 'oddity';
UPDATE public.potions SET base = (ARRAY['water', 'wine', 'oil', 'spirits'])[1 + floor(random() * 4)::integer]
WHERE base IS NULL AND rarity <> 'oddity';
UPDATE public.potions SET ground = ingredients[1 + floor(random() * cardinality(ingredients))::integer]
WHERE ground IS NULL OR ground <> ALL (ingredients);

-- A page as its reader may see it: undiscovered pages carry only their rarity and teaser.
CREATE OR REPLACE FUNCTION public.potion_page(p_potion public.potions, p_discovered boolean)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path = public
AS $$
  SELECT jsonb_build_object('page', p_potion.page, 'rarity', p_potion.rarity, 'discovered', p_discovered)
    || CASE WHEN p_discovered THEN jsonb_build_object(
      'name', p_potion.name, 'effect', p_potion.effect, 'value', p_potion.value,
      'ingredients', to_jsonb(p_potion.ingredients), 'base', p_potion.base,
      'ground', p_potion.ground, 'heat', p_potion.heat, 'image_url', p_potion.image_url
    ) || CASE WHEN p_potion.rarity = 'oddity' THEN jsonb_build_object('essences', to_jsonb(p_potion.essences)) ELSE '{}'::jsonb END ELSE jsonb_build_object('teaser', p_potion.teaser) END
$$;

-- The happy accident a mixture makes.
CREATE OR REPLACE FUNCTION public.potion_oddity(p_mix text[])
RETURNS public.potions LANGUAGE sql STABLE SET search_path = public
AS $$
  WITH parts AS (
    SELECT i.essence, count(*) AS n FROM public.potion_ingredients AS i WHERE i.id = ANY (p_mix) GROUP BY i.essence
  ), shape AS (
    SELECT count(*) AS kinds, max(n) AS most, sum(n) AS total FROM parts
  )
  SELECT p.* FROM public.potions AS p, shape
  WHERE p.rarity = 'oddity' AND p.essences = CASE
    WHEN kinds = 4 THEN ARRAY['medley']
    WHEN total = 4 AND kinds = 2 AND most = 2 THEN ARRAY['pairs']
    WHEN most = 1 THEN (SELECT array_agg(essence ORDER BY essence) FROM parts)
    ELSE (SELECT array_agg(essence) FROM parts WHERE n = shape.most)
  END
$$;

-- A flawed version of a potion: the same effect with a caveat for everything that went wrong, at half the price.
CREATE OR REPLACE FUNCTION public.potion_flawed(p_potion public.potions, p_flaws text[])
RETURNS jsonb LANGUAGE sql STABLE SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'page', p_potion.page,
    'name', CASE p_flaws[1] WHEN 'hot' THEN 'Scorched ' WHEN 'cool' THEN 'Half-Cooked ' WHEN 'ground' THEN 'Badly Ground ' ELSE 'Misbegotten ' END
      || regexp_replace(p_potion.name, '^The ', ''),
    'effect', p_potion.effect,
    'caveats', (
      SELECT COALESCE(jsonb_agg(c.caveat ORDER BY array_position(p_flaws, c.flaw)), '[]'::jsonb)
      FROM public.potion_caveats AS c WHERE c.flaw = ANY (p_flaws) AND c.variant = p_potion.page % 6
    ),
    'value', CASE WHEN p_potion.value ~ '^[0-9]{1,6} gp$' THEN (split_part(p_potion.value, ' ', 1)::integer / 2) || ' gp' ELSE p_potion.value END,
    'image_url', p_potion.image_url
  )
$$;

-- What one try proved about one potion. With two or more of its ingredients, everything. With only one,
-- that one of them belongs, but not which. With none, that none of them do.
-- heat_off is 1 when the flame was too hot and -1 when too low.
CREATE OR REPLACE FUNCTION public.potion_verdict(p_potion public.potions, p_base text, p_ingredients text[], p_ground text, p_heat text)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path = public
AS $$
  SELECT jsonb_build_object('page', p_potion.page, 'mix', to_jsonb(p_ingredients), 'matches', shared.n)
    || CASE
      WHEN shared.n = 1 THEN jsonb_build_object('ingredients', '{}'::jsonb)
      ELSE jsonb_build_object('ingredients', (SELECT jsonb_object_agg(x, x = ANY (p_potion.ingredients)) FROM unnest(p_ingredients) AS x))
    END
    || CASE WHEN shared.n < 2 THEN '{}'::jsonb ELSE jsonb_build_object(
      'complete', p_ingredients @> p_potion.ingredients AND p_ingredients <@ p_potion.ingredients,
      'base', p_base, 'base_right', p_base = p_potion.base,
      'ground', p_ground, 'ground_right', p_ground = p_potion.ground,
      'heat', p_heat, 'heat_off', sign(
        array_position(ARRAY['low', 'steady', 'high'], p_heat) - array_position(ARRAY['low', 'steady', 'high'], p_potion.heat)
      )
    ) END
  FROM (SELECT count(*) AS n FROM unnest(p_ingredients) AS x WHERE x = ANY (p_potion.ingredients)) AS shared
$$;

-- Ingredients of a page that a player's own tries have proven.
CREATE OR REPLACE FUNCTION public.potion_proven(p_user uuid, p_potion public.potions)
RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(array_agg(DISTINCT x), '{}')
  FROM public.potion_notes AS n
  CROSS JOIN LATERAL (SELECT array_agg(i) AS hits FROM unnest(n.ingredients) AS i WHERE i = ANY (p_potion.ingredients)) AS shared
  CROSS JOIN LATERAL unnest(shared.hits) AS x
  WHERE n.user_id = p_user AND n.page = p_potion.page AND cardinality(shared.hits) >= 2
$$;

-- Writes a try on a page and returns its verdict. The second different mixture with at least two right
-- ingredients earns a clue, and on a rare page the fourth earns another. The mystery page never gives one.
CREATE OR REPLACE FUNCTION public.potion_note(p_user uuid, p_page smallint, p_base text, p_mix text[], p_ground text, p_heat text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_potion public.potions;
  v_proven text[];
  v_bought text[] := '{}';
  v_tries integer;
  v_leads integer;
  v_lead public.potion_ingredients;
  v_decoy text;
BEGIN
  SELECT * INTO v_potion FROM public.potions AS p WHERE p.page = p_page;
  INSERT INTO public.potion_notes (user_id, page, base, ingredients, ground, heat)
  VALUES (p_user, p_page, p_base, p_mix, p_ground, p_heat) ON CONFLICT DO NOTHING;

  SELECT count(DISTINCT n.ingredients) INTO v_tries FROM public.potion_notes AS n
  WHERE n.user_id = p_user AND n.page = p_page
    AND (SELECT count(*) FROM unnest(n.ingredients) AS x WHERE x = ANY (v_potion.ingredients)) >= 2;
  SELECT count(*) INTO v_leads FROM public.potion_leads AS l WHERE l.user_id = p_user AND l.page = p_page;

  IF v_potion.rarity <> 'mystery' AND ((v_leads = 0 AND v_tries >= 2) OR (v_leads = 1 AND v_tries >= 4 AND v_potion.rarity = 'rare')) THEN
    v_proven := public.potion_proven(p_user, v_potion);
    IF to_regclass('public.potion_clues') IS NOT NULL THEN -- nobody needs a clue to something they paid for
      EXECUTE 'SELECT COALESCE(array_agg(ingredient), ''{}'') FROM public.potion_clues WHERE user_id = $1 AND page = $2'
      INTO v_bought USING p_user, p_page;
    END IF;
    SELECT i.* INTO v_lead FROM public.potion_ingredients AS i
    WHERE i.id = ANY (v_potion.ingredients) AND i.id <> ALL (v_proven) AND i.id <> ALL (v_bought)
      AND NOT EXISTS (SELECT 1 FROM public.potion_leads AS l WHERE l.user_id = p_user AND l.page = p_page AND l.ingredient = i.id)
    ORDER BY random() LIMIT 1;
    IF FOUND THEN
      IF v_lead.rarity <> 'common' THEN
        -- An ingredient already crossed off this page would give the false essence away.
        SELECT i.essence INTO v_decoy FROM public.potion_ingredients AS i
        WHERE i.rarity = v_lead.rarity AND i.id <> v_lead.id AND NOT EXISTS (
          SELECT 1 FROM public.potion_notes AS n
          WHERE n.user_id = p_user AND n.page = p_page AND i.id = ANY (n.ingredients)
            AND (SELECT count(*) FROM unnest(n.ingredients) AS x WHERE x = ANY (v_potion.ingredients)) <> 1
        ) ORDER BY random() LIMIT 1;
      END IF;
      INSERT INTO public.potion_leads (user_id, page, ingredient, essences)
      VALUES (p_user, p_page, v_lead.id, (SELECT array_agg(e ORDER BY e) FROM unnest(ARRAY[v_lead.essence, v_decoy]) AS e WHERE e IS NOT NULL))
      ON CONFLICT DO NOTHING;
    END IF;
  END IF;
  RETURN public.potion_verdict(v_potion, p_base, p_mix, p_ground, p_heat);
END
$$;

-- What a player has left today. The DM's supplies never run out, for testing, unless the DM is previewing
-- the site as a player. For anyone else p_as_player changes nothing.
DROP FUNCTION IF EXISTS public.potion_bench(uuid);
CREATE OR REPLACE FUNCTION public.potion_bench(p_user uuid, p_as_player boolean)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'endless', NOT COALESCE(p_as_player, false) AND EXISTS (SELECT 1 FROM public.profiles AS p WHERE p.id = p_user AND lower(trim(p.role)) = 'dm'),
    'chances', 3 - COALESCE(b.failed_tries, 0),
    'stock', (
      SELECT jsonb_object_agg(i.id, greatest(0, i.per_day - COALESCE((b.spent ->> i.id)::integer, 0))) FROM public.potion_ingredients AS i
    )
  )
  FROM (SELECT 1) AS always
  LEFT JOIN public.potion_benches AS b
    ON b.user_id = p_user AND b.day = (clock_timestamp() AT TIME ZONE 'UTC')::date
$$;

DROP FUNCTION IF EXISTS public.get_potion_book();
CREATE OR REPLACE FUNCTION public.get_potion_book(p_as_player boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_user uuid := auth.uid();
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in to open your potion-notebook.'; END IF;
  RETURN jsonb_build_object(
    'pages', (
      SELECT COALESCE(jsonb_agg(
        public.potion_page(p, d.page IS NOT NULL)
          || CASE WHEN h.page IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('hint', p.hint) END
        ORDER BY p.page), '[]'::jsonb)
      FROM public.potions AS p
      LEFT JOIN public.potion_discoveries AS d ON d.page = p.page AND d.user_id = v_user
      LEFT JOIN public.potion_hints AS h ON h.page = p.page AND h.user_id = v_user
    ),
    'failures', (
      SELECT COALESCE(jsonb_agg(to_jsonb(f.ingredients)), '[]'::jsonb)
      FROM public.potion_failures AS f WHERE f.user_id = v_user
    ),
    'notes', (
      SELECT COALESCE(jsonb_agg(public.potion_verdict(p, n.base, n.ingredients, n.ground, n.heat) ORDER BY n.id), '[]'::jsonb)
      FROM public.potion_notes AS n JOIN public.potions AS p ON p.page = n.page
      WHERE n.user_id = v_user
    ),
    -- A clue is done with once its ingredient has been proven.
    'leads', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('page', l.page, 'rarity', i.rarity, 'essences', to_jsonb(l.essences)) ORDER BY l.earned_at), '[]'::jsonb)
      FROM public.potion_leads AS l
      JOIN public.potions AS p ON p.page = l.page
      JOIN public.potion_ingredients AS i ON i.id = l.ingredient
      WHERE l.user_id = v_user AND l.ingredient <> ALL (public.potion_proven(v_user, p))
    ),
    'flaws', (
      SELECT COALESCE(jsonb_agg(public.potion_flawed(p, f.flaws) ORDER BY f.page), '[]'::jsonb)
      FROM public.potion_flaws AS f JOIN public.potions AS p ON p.page = f.page
      WHERE f.user_id = v_user
        AND NOT EXISTS (SELECT 1 FROM public.potion_discoveries AS d WHERE d.user_id = v_user AND d.page = f.page)
    ),
    'pursuing', (SELECT b.pursuing FROM public.potion_benches AS b WHERE b.user_id = v_user),
    -- The pages to choose between, if the last try is still waiting for an answer.
    'pending', (SELECT b.pending -> 'pages' FROM public.potion_benches AS b WHERE b.user_id = v_user AND (b.pending ->> 'owed')::boolean),
    'bench', public.potion_bench(v_user, p_as_player),
    'crafted_page', (
      SELECT c.page FROM public.potion_crafts AS c
      WHERE c.user_id = v_user AND c.rest_id = public.current_long_rest()
    )
  );
END
$$;

-- Earlier versions asked for less. They have to go, or they would let players skip the method.
DROP FUNCTION IF EXISTS public.brew_potion(text[]);
DROP FUNCTION IF EXISTS public.brew_potion(text[], text);
DROP FUNCTION IF EXISTS public.brew_potion(text, text[], text, text, boolean);

-- Writes a waiting try on the chosen page if it is one of those it could belong to. If not, and no page has
-- had it yet, it goes to the page it came closest to.
CREATE OR REPLACE FUNCTION public.settle_potion_try(p_user uuid, p_pending jsonb, p_page integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_try jsonb := p_pending -> 'try';
  v_page smallint;
BEGIN
  IF p_pending -> 'pages' @> to_jsonb(p_page) THEN v_page := p_page;
  ELSIF (p_pending ->> 'owed')::boolean THEN v_page := (p_pending ->> 'closest')::smallint;
  END IF;
  IF v_page IS NULL THEN RETURN NULL; END IF;
  RETURN public.potion_note(p_user, v_page, v_try ->> 'base', ARRAY(SELECT jsonb_array_elements_text(v_try -> 'mix')), v_try ->> 'ground', v_try ->> 'heat');
END
$$;

-- One try. p_spilled means the player poured at the wrong moment, so it fails even if all else is right.
-- A failed try is judged against the page the player is working on, and against another undiscovered page
-- if it came closer to that. With no page chosen, a try that shares two or more ingredients with several
-- undiscovered potions waits in pending until pursue_potion says which of them it was for.
-- A well-timed try always makes something: a flawed potion if the ingredients were right, and otherwise
-- the happy accident those essences lead to.
CREATE OR REPLACE FUNCTION public.brew_potion(p_base text, p_ingredients text[], p_ground text, p_heat text, p_spilled boolean, p_as_player boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_today date := (clock_timestamp() AT TIME ZONE 'UTC')::date;
  v_mix text[];
  v_potion public.potions;
  v_closest public.potions;
  v_closest_n integer;
  v_pages smallint[]; -- undiscovered pages that share at least two ingredients with this mixture
  v_note jsonb;
  v_other jsonb;
  v_oddity public.potions;
  v_flaws text[];
  v_made jsonb;
  v_new integer;
  v_try jsonb;
  v_bench public.potion_benches;
  v_missing text;
  v_result jsonb;
  v_lost text[] := '{}';
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in before brewing.'; END IF;
  SELECT array_agg(i.id ORDER BY i.id) INTO v_mix
  FROM public.potion_ingredients AS i WHERE i.id = ANY (p_ingredients);
  IF COALESCE(cardinality(p_ingredients), 0) NOT IN (3, 4) OR cardinality(v_mix) IS DISTINCT FROM cardinality(p_ingredients) THEN
    RAISE EXCEPTION 'Choose three or four different ingredients.';
  END IF;
  IF p_base IS NULL OR p_base NOT IN ('water', 'wine', 'oil', 'spirits') THEN RAISE EXCEPTION 'Choose a base.'; END IF;
  IF p_ground IS NULL OR p_ground <> ALL (v_mix) THEN RAISE EXCEPTION 'Choose one ingredient to grind.'; END IF;
  IF p_heat IS NULL OR p_heat NOT IN ('low', 'steady', 'high') THEN RAISE EXCEPTION 'Choose a flame.'; END IF;

  -- Locking the bench makes two tries at once wait for each other.
  INSERT INTO public.potion_benches (user_id, day) VALUES (v_user, v_today) ON CONFLICT DO NOTHING;
  SELECT * INTO v_bench FROM public.potion_benches AS b WHERE b.user_id = v_user FOR UPDATE;
  IF v_bench.day <> v_today THEN
    v_bench.day := v_today;
    v_bench.failed_tries := 0;
    v_bench.spent := '{}'::jsonb;
  END IF;

  SELECT * INTO v_potion FROM public.potions AS p WHERE p.ingredients = v_mix;
  IF EXISTS (SELECT 1 FROM public.potion_discoveries AS d WHERE d.user_id = v_user AND d.page = v_potion.page) THEN
    RETURN jsonb_build_object('result', 'known', 'potion', public.potion_page(v_potion, true), 'bench', public.potion_bench(v_user, p_as_player));
  END IF;

  IF (public.potion_bench(v_user, p_as_player) ->> 'endless')::boolean THEN
    v_bench.failed_tries := -1; -- never reaches a third failure
    v_bench.spent := '{}'::jsonb; -- and refills what a player preview used up
  ELSE
    SELECT i.id INTO v_missing FROM public.potion_ingredients AS i
    WHERE i.id = ANY (v_mix) AND COALESCE((v_bench.spent ->> i.id)::integer, 0) >= i.per_day LIMIT 1;
    IF FOUND THEN RAISE EXCEPTION 'You have no % left today.', initcap(replace(v_missing, '-', ' ')); END IF;
  END IF;

  -- A try nobody chose a page for goes to the closest one, unless this is the same try sent again.
  v_try := jsonb_build_object('base', p_base, 'mix', to_jsonb(v_mix), 'ground', p_ground, 'heat', p_heat);
  IF (v_bench.pending ->> 'owed')::boolean AND v_bench.pending -> 'try' <> v_try THEN
    PERFORM public.settle_potion_try(v_user, v_bench.pending, NULL);
  END IF;
  v_bench.pending := NULL;

  IF v_potion.base = p_base AND v_potion.ground = p_ground AND v_potion.heat = p_heat AND NOT COALESCE(p_spilled, false) THEN
    INSERT INTO public.potion_discoveries (user_id, page) VALUES (v_user, v_potion.page) ON CONFLICT DO NOTHING;
    IF v_bench.pursuing = v_potion.page THEN v_bench.pursuing := NULL; END IF;
    v_result := jsonb_build_object('result', 'discovered', 'potion', public.potion_page(v_potion, true));
  ELSE
    IF NOT COALESCE(p_spilled, false) THEN
      IF v_potion.page IS NULL THEN
        INSERT INTO public.potion_failures (user_id, ingredients) VALUES (v_user, v_mix) ON CONFLICT DO NOTHING;
        v_oddity := public.potion_oddity(v_mix);
        IF v_oddity.page IS NOT NULL THEN
          INSERT INTO public.potion_discoveries (user_id, page) VALUES (v_user, v_oddity.page) ON CONFLICT DO NOTHING;
          GET DIAGNOSTICS v_new = ROW_COUNT;
          v_made := jsonb_build_object('kind', 'oddity', 'new', v_new > 0, 'potion', public.potion_page(v_oddity, true));
        END IF;
      ELSE
        v_flaws := array_remove(ARRAY[
          CASE sign(array_position(ARRAY['low', 'steady', 'high'], p_heat) - array_position(ARRAY['low', 'steady', 'high'], v_potion.heat))
            WHEN 1 THEN 'hot' WHEN -1 THEN 'cool' END,
          CASE WHEN p_ground <> v_potion.ground THEN 'ground' END,
          CASE WHEN p_base <> v_potion.base THEN 'base' END
        ], NULL);
        v_made := jsonb_build_object(
          'kind', 'flawed', 'potion', public.potion_flawed(v_potion, v_flaws),
          'new', NOT EXISTS (SELECT 1 FROM public.potion_flaws AS f WHERE f.user_id = v_user AND f.page = v_potion.page)
        );
        INSERT INTO public.potion_flaws AS f (user_id, page, flaws) VALUES (v_user, v_potion.page, v_flaws)
        ON CONFLICT (user_id, page) DO UPDATE SET flaws = EXCLUDED.flaws, made_at = now();
      END IF;
    END IF;
    SELECT COALESCE(array_agg(p.page ORDER BY p.page), '{}') INTO v_pages
    FROM public.potions AS p
    WHERE (SELECT count(*) FROM unnest(v_mix) AS x WHERE x = ANY (p.ingredients)) >= 2
      AND NOT EXISTS (SELECT 1 FROM public.potion_discoveries AS d WHERE d.user_id = v_user AND d.page = p.page);
    -- Ties go to a potion the player already has notes, a hint or the same number of ingredients for.
    SELECT p.* INTO v_closest
    FROM public.potions AS p
    CROSS JOIN LATERAL (SELECT count(*) AS n FROM unnest(v_mix) AS x WHERE x = ANY (p.ingredients)) AS shared
    WHERE p.page = ANY (v_pages)
    ORDER BY (p.ingredients = v_mix) DESC, shared.n DESC,
      EXISTS (SELECT 1 FROM public.potion_notes AS n WHERE n.user_id = v_user AND n.page = p.page) DESC,
      EXISTS (SELECT 1 FROM public.potion_hints AS h WHERE h.user_id = v_user AND h.page = p.page) DESC,
      (cardinality(p.ingredients) = cardinality(v_mix)) DESC, p.page
    LIMIT 1;
    v_closest_n := (SELECT count(*) FROM unnest(v_mix) AS x WHERE x = ANY (v_closest.ingredients));

    IF v_bench.pursuing IS NOT NULL THEN
      v_note := public.potion_note(v_user, v_bench.pursuing, p_base, v_mix, p_ground, p_heat);
      IF v_closest_n > (v_note ->> 'matches')::integer THEN
        v_other := public.potion_note(v_user, v_closest.page, p_base, v_mix, p_ground, p_heat);
      END IF;
      v_pages := array_remove(v_pages, v_bench.pursuing);
    ELSIF cardinality(v_pages) = 1 OR v_closest.ingredients = v_mix THEN
      -- Only one page it could be, so the player is working on that one now.
      v_bench.pursuing := v_closest.page;
      v_note := public.potion_note(v_user, v_closest.page, p_base, v_mix, p_ground, p_heat);
      v_pages := array_remove(v_pages, v_closest.page);
    END IF;
    IF cardinality(v_pages) > 0 THEN
      v_bench.pending := jsonb_build_object('try', v_try, 'pages', to_jsonb(v_pages), 'closest', v_closest.page, 'owed', v_note IS NULL);
    END IF;
    v_result := jsonb_build_object(
      'result', CASE WHEN v_note IS NULL AND cardinality(v_pages) = 0 THEN 'nothing' ELSE 'close' END,
      'note', v_note, 'other', v_other, 'made', v_made, 'choices', to_jsonb(v_pages),
      'spilled', COALESCE(p_spilled, false), 'real', v_potion.page IS NOT NULL
    );
  END IF;

  IF v_result ->> 'result' = 'discovered' THEN
    v_bench.failed_tries := 0;
  ELSIF v_bench.failed_tries >= 0 AND COALESCE(p_spilled, false) THEN -- a well-timed pour never costs a chance
    v_bench.failed_tries := v_bench.failed_tries + 1;
    IF v_bench.failed_tries >= 3 THEN
      v_lost := v_mix;
      SELECT v_bench.spent || jsonb_object_agg(x, COALESCE((v_bench.spent ->> x)::integer, 0) + 1)
      INTO v_bench.spent FROM unnest(v_lost) AS x;
      v_bench.failed_tries := 0;
    END IF;
  END IF;
  UPDATE public.potion_benches SET day = v_bench.day, failed_tries = greatest(v_bench.failed_tries, 0),
    used = '{}', spent = v_bench.spent, pursuing = v_bench.pursuing, pending = v_bench.pending
  WHERE user_id = v_user;
  RETURN v_result || jsonb_build_object(
    'lost', to_jsonb(v_lost), 'bench', public.potion_bench(v_user, p_as_player), 'book', public.get_potion_book(p_as_player)
  );
END
$$;

-- Chooses the page to work on, or none with NULL. A waiting try goes to the chosen page if it could
-- belong there, and otherwise to the page it came closest to.
CREATE OR REPLACE FUNCTION public.pursue_potion(p_page integer, p_as_player boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_bench public.potion_benches;
  v_note jsonb;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in before brewing.'; END IF;
  IF p_page IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.potions AS p WHERE p.page = p_page) THEN
      RAISE EXCEPTION 'That page is not in the notebook.';
    END IF;
    IF EXISTS (SELECT 1 FROM public.potions AS p WHERE p.page = p_page AND p.rarity = 'oddity') THEN
      RAISE EXCEPTION 'Nobody sets out to make one of these.';
    END IF;
    IF EXISTS (SELECT 1 FROM public.potion_discoveries AS d WHERE d.user_id = v_user AND d.page = p_page) THEN
      RAISE EXCEPTION 'You already know this recipe.';
    END IF;
  END IF;
  INSERT INTO public.potion_benches (user_id, day) VALUES (v_user, (clock_timestamp() AT TIME ZONE 'UTC')::date) ON CONFLICT DO NOTHING;
  SELECT * INTO v_bench FROM public.potion_benches AS b WHERE b.user_id = v_user FOR UPDATE;
  v_note := public.settle_potion_try(v_user, v_bench.pending, p_page);
  UPDATE public.potion_benches SET pursuing = p_page, pending = NULL WHERE user_id = v_user;
  RETURN jsonb_build_object('note', v_note, 'book', public.get_potion_book(p_as_player));
END
$$;

-- Bottles a discovered potion, or the flawed version of one that has not been made properly yet.
CREATE OR REPLACE FUNCTION public.craft_potion(p_page integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_potion public.potions;
  v_bottle jsonb;
  v_new integer;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in before crafting a potion.'; END IF;
  IF EXISTS (SELECT 1 FROM public.profiles AS p WHERE p.id = v_user AND lower(trim(p.role)) = 'dm') THEN
    RAISE EXCEPTION 'DM accounts have no inventory to put a potion in.';
  END IF;
  SELECT * INTO v_potion FROM public.potions AS p WHERE p.page = p_page;
  IF EXISTS (SELECT 1 FROM public.potion_discoveries AS d WHERE d.page = p_page AND d.user_id = v_user) THEN
    v_bottle := jsonb_build_object('name', v_potion.name, 'effect', v_potion.effect, 'value', v_potion.value);
  ELSE
    SELECT public.potion_flawed(v_potion, f.flaws) INTO v_bottle
    FROM public.potion_flaws AS f WHERE f.page = p_page AND f.user_id = v_user;
    IF NOT FOUND THEN RAISE EXCEPTION 'You have not discovered that potion yet.'; END IF;
    v_bottle := jsonb_set(v_bottle, '{effect}', to_jsonb((v_bottle ->> 'effect') || ' Caveat: '
      || (SELECT string_agg(c, ' ') FROM jsonb_array_elements_text(v_bottle -> 'caveats') AS c)));
  END IF;

  INSERT INTO public.potion_crafts (user_id, rest_id, page)
  VALUES (v_user, public.current_long_rest(), v_potion.page)
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS v_new = ROW_COUNT;
  IF v_new = 0 THEN
    RAISE EXCEPTION 'You have already crafted a potion since the last long rest.';
  END IF;

  INSERT INTO public.player_inventories (user_id, loot_id, item_name, item_description, item_value, quantity, image_url)
  VALUES (v_user, NULL, v_bottle ->> 'name', v_bottle ->> 'effect', v_bottle ->> 'value', 1, v_potion.image_url);
  RETURN jsonb_build_object('page', v_potion.page, 'name', v_bottle ->> 'name');
END
$$;

REVOKE ALL ON FUNCTION public.current_long_rest(), public.declare_long_rest(),
  public.potion_page(public.potions, boolean), public.potion_verdict(public.potions, text, text[], text, text),
  public.potion_bench(uuid, boolean), public.get_potion_book(boolean),
  public.potion_oddity(text[]), public.potion_flawed(public.potions, text[]),
  public.potion_proven(uuid, public.potions), public.potion_note(uuid, smallint, text, text[], text, text),
  public.settle_potion_try(uuid, jsonb, integer), public.pursue_potion(integer, boolean),
  public.brew_potion(text, text[], text, text, boolean, boolean), public.craft_potion(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.declare_long_rest(), public.get_potion_book(boolean), public.pursue_potion(integer, boolean),
  public.brew_potion(text, text[], text, text, boolean, boolean), public.craft_potion(integer) TO authenticated;

-- Lets open workshops notice a long rest the moment it is declared.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
    AND NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'long_rests'
    ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.long_rests;
  END IF;
END
$$;

NOTIFY pgrst, 'reload schema';
