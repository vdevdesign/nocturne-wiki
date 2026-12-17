-- Closes the campaign's private tables to everyone who should not read them.
-- Run once in the Supabase SQL editor, after the site version that reads through readShared() is live.
-- Safe to run again. No campaign data is changed or deleted. If any step fails, nothing is applied.
--
-- Afterwards:
--   Not signed in      nothing can be read or changed; only a password reset can be requested.
--   Signed-in player   visible characters without their private parts, visible NPCs, worldbook entries,
--                      loot and summaries (never a summary's DM secret), plus everything on their own
--                      character except its DM secret, and any item they carry.
--   DM                 everything.
--
-- The older rules on these tables are replaced. To keep a copy of them, run this by itself first and save the result:
--   SELECT tablename, policyname, cmd, roles, qual, with_check FROM pg_policies WHERE schemaname = 'public';

BEGIN;

-- A failed check here stops the script before it changes anything.
DO $$
DECLARE v_function text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles AS p WHERE lower(trim(p.role)) = 'dm') THEN
    RAISE EXCEPTION 'No account has the dm role, so running this would lock everyone out of the DM pages.';
  END IF;

  -- New accounts get their profile from a trigger. It has to run with its owner's rights to pass the rules below.
  SELECT p.proname INTO v_function
  FROM pg_trigger AS t JOIN pg_proc AS p ON p.oid = t.tgfoid
  WHERE t.tgrelid = 'auth.users'::regclass AND NOT t.tgisinternal AND NOT p.prosecdef
    AND p.prosrc ~* '(profiles|characters)'
  LIMIT 1;
  IF v_function IS NOT NULL THEN
    RAISE EXCEPTION 'The sign-up function "%" must be SECURITY DEFINER first, or new accounts would fail.', v_function;
  END IF;
END
$$;

-- The DM's "visible to players" switch on loot and summaries. Does nothing where it already exists.
ALTER TABLE public.loot ADD COLUMN IF NOT EXISTS visible_to_players boolean NOT NULL DEFAULT true;
ALTER TABLE public.session_summaries ADD COLUMN IF NOT EXISTS visible_to_players boolean NOT NULL DEFAULT true;

-- ---------------------------------------------------------------------------
-- 1. Visitors who are not signed in
-- ---------------------------------------------------------------------------
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon;
-- Tables made later start closed to visitors too.
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;

DO $$
BEGIN
  IF to_regclass('public.password_reset_requests') IS NOT NULL THEN
    GRANT INSERT ON TABLE public.password_reset_requests TO anon;
  END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- 2. Who is asking
-- ---------------------------------------------------------------------------
-- The same function as in supabase-gold-market.sql.
CREATE OR REPLACE FUNCTION public.is_campaign_dm()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.profiles AS p WHERE p.id = auth.uid() AND lower(trim(p.role)) = 'dm') $$;

-- A character belongs to the account whose username is its id, whose email is its owner_email,
-- or who is named in a "player: name" tag. Usernames only count on @campaign.local accounts, so nobody
-- can claim a character by signing up as the same name at another address.
CREATE OR REPLACE FUNCTION public.owns_character(p_character public.characters)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM auth.users AS u
    CROSS JOIN LATERAL (
      SELECT lower(u.email) AS email,
        CASE WHEN lower(u.email) LIKE '%@campaign.local' THEN split_part(lower(u.email), '@', 1) END AS username
    ) AS me
    WHERE u.id = auth.uid()
      AND (
        lower(btrim(p_character.id::text)) IN (me.username, u.id::text)
        OR lower(btrim(to_jsonb(p_character) ->> 'owner_email')) = me.email
        OR EXISTS (
          SELECT 1
          FROM jsonb_array_elements_text(
            CASE jsonb_typeof(to_jsonb(p_character.tags))
              WHEN 'array' THEN to_jsonb(p_character.tags)
              WHEN 'string' THEN to_jsonb(string_to_array(to_jsonb(p_character.tags) #>> '{}', '|'))
              ELSE '[]'::jsonb
            END) AS tag(value)
          WHERE lower(btrim((regexp_match(tag.value, '^\s*player\s*[:=-]\s*(.+?)\s*$', 'i'))[1])) IN (me.username, me.email, u.id::text)
        )
      )
  )
$$;

-- True for an item in the asking player's own inventory, even when the DM has hidden it from the loot page.
CREATE OR REPLACE FUNCTION public.carries_loot(p_loot text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.player_inventories AS i WHERE i.user_id = auth.uid() AND i.loot_id::text = p_loot) $$;

REVOKE ALL ON FUNCTION public.is_campaign_dm(), public.owns_character(public.characters), public.carries_loot(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_campaign_dm(), public.owns_character(public.characters), public.carries_loot(text) TO authenticated;

-- ---------------------------------------------------------------------------
-- 3. Start from a clean slate: every older rule on these tables goes, whatever it was called
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_table text;
  v_policy record;
BEGIN
  FOREACH v_table IN ARRAY ARRAY['characters', 'npcs', 'profiles', 'loot', 'worldbook', 'session_summaries',
    'lore', 'encounters', 'session_skeletons', 'character_template_secrets'] LOOP
    FOR v_policy IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = v_table LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', v_policy.policyname, v_table);
    END LOOP;
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_table);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM authenticated', v_table);

    -- The DM manages every row. On profiles this only opens reading: roles are set in the Supabase dashboard.
    IF v_table <> 'profiles' THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO authenticated', v_table);
      EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO authenticated
        USING ((SELECT public.is_campaign_dm())) WITH CHECK ((SELECT public.is_campaign_dm()))', v_table || '_dm', v_table);
    END IF;
  END LOOP;
END
$$;

-- ---------------------------------------------------------------------------
-- 4. What signed-in players may read and change
-- ---------------------------------------------------------------------------
-- The site needs every account's id, username, role and house for menus, chat and whispers.
CREATE POLICY profiles_read ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY profiles_update_own ON public.profiles FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid())) WITH CHECK (id = (SELECT auth.uid()));
GRANT SELECT ON TABLE public.profiles TO authenticated;
-- Only the look of the site. Nobody can make themselves the DM.
GRANT UPDATE (theme, custom_css) ON TABLE public.profiles TO authenticated;

CREATE POLICY npcs_read_visible ON public.npcs FOR SELECT TO authenticated USING (COALESCE(visible_to_players, true));
CREATE POLICY worldbook_read_visible ON public.worldbook FOR SELECT TO authenticated USING (visible_to_players);
CREATE POLICY loot_read_visible_or_carried ON public.loot FOR SELECT TO authenticated
  USING (COALESCE(visible_to_players, true) OR public.carries_loot(id::text));

-- Characters: the table itself only gives out ids. Everything else comes from visible_characters() below,
-- because private and public text sit in the same row.
REVOKE SELECT ON TABLE public.characters FROM authenticated;
GRANT SELECT (id, visible_to_players) ON TABLE public.characters TO authenticated;
CREATE POLICY characters_read_own ON public.characters FOR SELECT TO authenticated USING (public.owns_character(characters));
CREATE POLICY characters_update_own ON public.characters FOR UPDATE TO authenticated
  USING (public.owns_character(characters)) WITH CHECK (public.owns_character(characters));

-- A player's save only changes the parts players edit on the site. The rest keeps its old value.
CREATE OR REPLACE FUNCTION public.keep_dm_character_fields()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.is_campaign_dm() THEN RETURN NEW; END IF;
  RETURN jsonb_populate_record(OLD, (
    SELECT jsonb_object_agg(field.key, field.value) FROM jsonb_each(to_jsonb(NEW)) AS field
    WHERE field.key IN ('bio', 'public_bio', 'appearance', 'house', 'updated_at',
      'image_url', 'image_url_pending', 'image_approval_status')
  ));
END
$$;
REVOKE ALL ON FUNCTION public.keep_dm_character_fields() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS keep_dm_character_fields ON public.characters;
CREATE TRIGGER keep_dm_character_fields BEFORE UPDATE ON public.characters
  FOR EACH ROW EXECUTE FUNCTION public.keep_dm_character_fields();

-- ---------------------------------------------------------------------------
-- 5. Reading rows that hold both public and private text
-- ---------------------------------------------------------------------------
-- Other players' characters list what may be shown, so a private column added later stays private.
CREATE OR REPLACE FUNCTION public.visible_characters()
RETURNS SETOF public.characters LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT shown.*
  FROM public.characters AS c
  CROSS JOIN (SELECT public.is_campaign_dm() AS dm) AS me
  CROSS JOIN LATERAL jsonb_populate_record(NULL::public.characters, CASE
    WHEN me.dm THEN to_jsonb(c)
    WHEN public.owns_character(c) THEN to_jsonb(c) - ARRAY['secret', 'secret_bio', 'dm_secret']
    ELSE (
      SELECT jsonb_object_agg(field.key, field.value) FROM jsonb_each(to_jsonb(c)) AS field
      WHERE field.key IN ('id', 'activity', 'visible_to_players')
        -- A hidden character still says whether its player is active, for the menus of players.
        OR (COALESCE(c.visible_to_players, true) AND field.key IN ('name', 'tags', 'order_index', 'updated_at',
          'house', 'race', 'class', 'level', 'age', 'hometown', 'appearance', 'public_bio', 'description', 'image_url'))
    )
  END) AS shown
  WHERE auth.uid() IS NOT NULL
$$;

CREATE OR REPLACE FUNCTION public.visible_session_summaries()
RETURNS SETOF public.session_summaries LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT shown.*
  FROM public.session_summaries AS s
  CROSS JOIN (SELECT public.is_campaign_dm() AS dm) AS me
  CROSS JOIN LATERAL jsonb_populate_record(NULL::public.session_summaries,
    CASE WHEN me.dm THEN to_jsonb(s) ELSE to_jsonb(s) - ARRAY['secret', 'dm_secret'] END) AS shown
  WHERE auth.uid() IS NOT NULL AND (me.dm OR COALESCE(s.visible_to_players, true))
$$;

REVOKE ALL ON FUNCTION public.visible_characters(), public.visible_session_summaries() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.visible_characters(), public.visible_session_summaries() TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;

-- Check: this lists any other table that still has no row rules at all. It should come back empty.
SELECT c.relname AS table_without_rules
FROM pg_class AS c
WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r' AND NOT c.relrowsecurity
ORDER BY 1;
