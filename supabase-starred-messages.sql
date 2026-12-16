-- Starred messages: Session Chat messages kept to remember later.
-- Run this in the Supabase SQL editor after supabase-session-chat-whispers.sql. Safe to run more than once.
-- A star keeps its own copy of the message, so it outlives the message and the chat it came from.

-- The copy. message_id is deliberately not a foreign key: deleting the original must not touch this.
CREATE TABLE IF NOT EXISTS public.starred_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id text NOT NULL UNIQUE,
  session_id text NOT NULL,
  sender_id text,
  sender_name text NOT NULL DEFAULT '',
  recipient_name text,
  content text NOT NULL,
  is_whisper boolean NOT NULL DEFAULT false,
  sent_at timestamptz
);

-- Whose Starred list each copy is in. Removing it from one list leaves the others alone.
CREATE TABLE IF NOT EXISTS public.message_stars (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  starred_id uuid NOT NULL REFERENCES public.starred_messages(id) ON DELETE CASCADE,
  starred_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  starred_by_name text NOT NULL DEFAULT '',
  starred_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, starred_id)
);
CREATE INDEX IF NOT EXISTS message_stars_starred_idx ON public.message_stars (starred_id);

ALTER TABLE public.starred_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_stars ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.starred_messages, public.message_stars FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.starred_messages, public.message_stars TO authenticated;

DROP POLICY IF EXISTS message_stars_read_own ON public.message_stars;
CREATE POLICY message_stars_read_own ON public.message_stars FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS starred_messages_read_own ON public.starred_messages;
CREATE POLICY starred_messages_read_own ON public.starred_messages FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.message_stars AS s WHERE s.starred_id = id AND s.user_id = (SELECT auth.uid())));

-- Stars a message for the caller, its sender and, for a whisper, the person it was sent to.
CREATE OR REPLACE FUNCTION public.star_message(p_message_id text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_message public.session_messages;
  v_is_dm boolean;
  v_name text;
  v_starred uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Sign in before starring messages.'; END IF;
  SELECT lower(trim(p.role)) = 'dm',
    CASE WHEN lower(trim(p.role)) = 'dm' THEN 'DM' ELSE initcap(split_part(p.email, '@', 1)) END
  INTO v_is_dm, v_name FROM public.profiles AS p WHERE p.id = v_user;

  SELECT * INTO v_message FROM public.session_messages AS m WHERE m.id::text = p_message_id;
  -- A whisper between other people gets the same answer as a message that does not exist.
  IF NOT FOUND OR (COALESCE(v_message.is_whisper, false) AND NOT COALESCE(v_is_dm, false)
    AND v_user::text IS DISTINCT FROM v_message.sender_id::text
    AND v_user::text IS DISTINCT FROM v_message.recipient_id::text) THEN
    RAISE EXCEPTION 'That message is no longer in the chat.';
  END IF;

  INSERT INTO public.starred_messages AS k
    (message_id, session_id, sender_id, sender_name, recipient_name, content, is_whisper, sent_at)
  VALUES (p_message_id, v_message.session_id::text, v_message.sender_id::text, COALESCE(v_message.sender_name, ''),
    v_message.recipient_name, v_message.content, COALESCE(v_message.is_whisper, false), v_message.created_at)
  ON CONFLICT (message_id) DO UPDATE SET session_id = EXCLUDED.session_id
  RETURNING k.id INTO v_starred;

  INSERT INTO public.message_stars (user_id, starred_id, starred_by, starred_by_name)
  SELECT u.id, v_starred, v_user, COALESCE(v_name, '')
  FROM auth.users AS u
  WHERE u.id = v_user OR u.id::text = v_message.sender_id::text
    OR (COALESCE(v_message.is_whisper, false) AND u.id::text = v_message.recipient_id::text)
  ON CONFLICT (user_id, starred_id) DO NOTHING;
END
$$;

-- Takes a message off the caller's own list. The copy goes once it is on nobody's list.
CREATE OR REPLACE FUNCTION public.unstar_message(p_message_id text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_starred uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in before changing your starred messages.'; END IF;
  -- Locked so that someone starring it at the same moment does not lose the copy.
  SELECT k.id INTO v_starred FROM public.starred_messages AS k WHERE k.message_id = p_message_id FOR UPDATE;
  DELETE FROM public.message_stars AS s WHERE s.starred_id = v_starred AND s.user_id = auth.uid();
  DELETE FROM public.starred_messages AS k
  WHERE k.id = v_starred AND NOT EXISTS (SELECT 1 FROM public.message_stars AS s WHERE s.starred_id = k.id);
END
$$;

REVOKE ALL ON FUNCTION public.star_message(text), public.unstar_message(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.star_message(text), public.unstar_message(text) TO authenticated;

-- Lets a message someone else starred appear in an open Starred list straight away.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
    AND NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'message_stars'
    ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.message_stars;
  END IF;
END
$$;

NOTIFY pgrst, 'reload schema';
