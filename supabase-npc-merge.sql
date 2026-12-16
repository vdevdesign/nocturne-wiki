-- Merges the duplicate NPC fields into one place each, keeping everything already written.
-- Run once in the Supabase SQL editor, after supabase-npc-management.sql. Running it again is harmless.
--
--   npcs.secret             moves into npc_secrets.secret, which only the DM can read. If an NPC has
--                           both, the old text is added below the newer one.
--   npcs.friendship_points  was one number shared by everybody. Points are now kept per player in
--                           npc_friendship_points, so any number above 0 is kept as a line in that
--                           NPC's DM notes. Give the points to the right player on the NPCs page.
--
-- A full copy of both old columns stays in npcs_before_merge, which only the SQL editor can read.

BEGIN;

CREATE TABLE IF NOT EXISTS public.npcs_before_merge (
  npc_id text PRIMARY KEY,
  name text,
  secret text,
  friendship_points text,
  saved_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.npcs_before_merge ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.npcs_before_merge FROM anon, authenticated;

DO $$
DECLARE
  has_secret boolean := EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'npcs' AND column_name = 'secret');
  has_points boolean := EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'npcs' AND column_name = 'friendship_points');
  npc record;
  old_text text;
BEGIN
  FOR npc IN SELECT n.id::text AS id, n.name, to_jsonb(n) AS fields FROM public.npcs n LOOP
    IF has_secret OR has_points THEN
      INSERT INTO public.npcs_before_merge (npc_id, name, secret, friendship_points)
      VALUES (npc.id, npc.name, npc.fields ->> 'secret', npc.fields ->> 'friendship_points')
      ON CONFLICT (npc_id) DO NOTHING;
    END IF;

    FOREACH old_text IN ARRAY ARRAY[
      btrim(COALESCE(npc.fields ->> 'secret', '')),
      CASE WHEN COALESCE(NULLIF(npc.fields ->> 'friendship_points', '')::numeric, 0) > 0
        THEN 'Earlier shared friendship points: ' || (npc.fields ->> 'friendship_points') || ' (not linked to a player)' ELSE '' END
    ] LOOP
      CONTINUE WHEN old_text = '';
      UPDATE public.npc_secrets s
      SET secret = concat_ws(E'\n\n', NULLIF(btrim(s.secret), ''), old_text)
      WHERE s.npc_id::text = npc.id AND position(old_text IN COALESCE(s.secret, '')) = 0;
      IF NOT EXISTS (SELECT 1 FROM public.npc_secrets s WHERE s.npc_id::text = npc.id) THEN
        INSERT INTO public.npc_secrets (npc_id, secret) VALUES (npc.id, old_text);
      END IF;
    END LOOP;
  END LOOP;
END $$;

ALTER TABLE public.npcs DROP COLUMN IF EXISTS secret;
ALTER TABLE public.npcs DROP COLUMN IF EXISTS friendship_points;

COMMIT;

NOTIFY pgrst, 'reload schema';
