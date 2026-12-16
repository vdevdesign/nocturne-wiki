-- Store each player's Elthizar schedule on their account, not their character.
CREATE TABLE IF NOT EXISTS public.player_course_schedules (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  schedule jsonb NOT NULL CHECK (jsonb_typeof(schedule) = 'object'),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.player_course_schedules ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.player_course_schedules FROM public, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.player_course_schedules TO authenticated;

DROP POLICY IF EXISTS "Players and DMs can read course schedules" ON public.player_course_schedules;
-- Class tags are part of the public player profile, so everyone signed in can read them.
CREATE POLICY "Players and DMs can read course schedules"
  ON public.player_course_schedules
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Players can create their course schedule" ON public.player_course_schedules;
CREATE POLICY "Players can create their course schedule"
  ON public.player_course_schedules
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Players and DMs can update course schedules" ON public.player_course_schedules;
CREATE POLICY "Players and DMs can update course schedules"
  ON public.player_course_schedules
  FOR UPDATE
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1
      FROM public.profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND lower(trim(profiles.role)) = 'dm'
    )
  )
  WITH CHECK (
    user_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1
      FROM public.profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND lower(trim(profiles.role)) = 'dm'
    )
  );

-- Move schedules saved by the earlier character-based version to their accounts.
ALTER TABLE public.characters
  ADD COLUMN IF NOT EXISTS course_schedule jsonb;

INSERT INTO public.player_course_schedules (user_id, schedule)
SELECT u.id, c.course_schedule - 'name' - 'house'
FROM auth.users AS u
JOIN public.characters AS c
  ON lower(c.id::text) = lower(split_part(u.email, '@', 1))
WHERE jsonb_typeof(c.course_schedule) = 'object'
ON CONFLICT (user_id) DO NOTHING;

DROP TRIGGER IF EXISTS course_schedule_requires_dm_approval ON public.characters;
-- Off while the schedules below are rewritten; it is created again after that.
DROP TRIGGER IF EXISTS course_schedule_requires_dm_approval ON public.player_course_schedules;
DROP FUNCTION IF EXISTS public.enforce_course_schedule_approval();
DROP POLICY IF EXISTS "characters_update_own_course_schedule" ON public.characters;
ALTER TABLE public.characters
  DROP COLUMN IF EXISTS course_schedule;

-- Potions replaced Arcane Foundations as a required course. Anyone who had chosen Potions keeps the
-- same classes, with Arcane Foundations now in the freed slot. Everyone else swaps Arcane Foundations
-- for Potions, and a Major Focus in it moves to Potions. Safe to run more than once.
CREATE OR REPLACE FUNCTION public.require_potions_course(p_schedule jsonb)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN jsonb_typeof(p_schedule -> 'core') IS DISTINCT FROM 'array' THEN p_schedule
    WHEN p_schedule -> 'core' ? 'potions' THEN jsonb_set(p_schedule, '{core}', (
      SELECT jsonb_agg(CASE WHEN course.value = 'potions' THEN 'arcane' ELSE course.value END ORDER BY course.position)
      FROM jsonb_array_elements_text(p_schedule -> 'core') WITH ORDINALITY AS course(value, position)
    ))
    WHEN p_schedule ->> 'major' = 'arcane' AND NOT (p_schedule -> 'core' ? 'arcane')
      THEN jsonb_set(p_schedule, '{major}', '"potions"')
    ELSE p_schedule
  END
$$;
REVOKE ALL ON FUNCTION public.require_potions_course(jsonb) FROM PUBLIC, anon, authenticated;

UPDATE public.player_course_schedules
SET schedule = public.require_potions_course(schedule)
WHERE schedule IS DISTINCT FROM public.require_potions_course(schedule);

CREATE OR REPLACE FUNCTION public.enforce_course_schedule_approval()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.schedule IS DISTINCT FROM OLD.schedule
     AND OLD.schedule IS NOT NULL
     AND NOT EXISTS (
       SELECT 1
       FROM public.profiles
       WHERE profiles.id = auth.uid()
         AND lower(trim(profiles.role)) = 'dm'
     ) THEN
    RAISE EXCEPTION 'Changes to an existing course schedule require DM approval.';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_course_schedule_approval() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS course_schedule_requires_dm_approval ON public.player_course_schedules;
CREATE TRIGGER course_schedule_requires_dm_approval
  BEFORE UPDATE OF schedule ON public.player_course_schedules
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_course_schedule_approval();

CREATE TABLE IF NOT EXISTS public.class_change_requests (
  id bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  requested_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  requester_name text NOT NULL,
  requested_schedule jsonb NOT NULL CHECK (jsonb_typeof(requested_schedule) = 'object'),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_by uuid REFERENCES auth.users(id),
  reviewed_at timestamptz
);

DROP POLICY IF EXISTS "Players can submit their class changes" ON public.class_change_requests;
DROP POLICY IF EXISTS "Players and DMs can read class changes" ON public.class_change_requests;
DROP POLICY IF EXISTS "DMs can update class changes" ON public.class_change_requests;
DROP INDEX IF EXISTS public.class_change_requests_one_pending_per_character;
ALTER TABLE public.class_change_requests
  DROP COLUMN IF EXISTS character_id;

-- If a player had requests for multiple characters, keep only the newest pending request.
WITH ranked_pending AS (
  SELECT id, row_number() OVER (PARTITION BY requested_by ORDER BY created_at DESC, id DESC) AS position
  FROM public.class_change_requests
  WHERE status = 'pending'
)
UPDATE public.class_change_requests AS requests
SET status = 'rejected',
    reviewed_at = now()
FROM ranked_pending
WHERE requests.id = ranked_pending.id
  AND ranked_pending.position > 1;

UPDATE public.class_change_requests
SET requested_schedule = public.require_potions_course(requested_schedule)
WHERE status = 'pending'
  AND requested_schedule IS DISTINCT FROM public.require_potions_course(requested_schedule);

CREATE UNIQUE INDEX IF NOT EXISTS class_change_requests_one_pending_per_user
  ON public.class_change_requests(requested_by)
  WHERE status = 'pending';

ALTER TABLE public.class_change_requests ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.class_change_requests FROM public, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.class_change_requests TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.class_change_requests_id_seq TO authenticated;

CREATE POLICY "Players can submit their class changes"
  ON public.class_change_requests
  FOR INSERT
  TO authenticated
  WITH CHECK (
    requested_by = (SELECT auth.uid())
    AND status = 'pending'
    AND reviewed_by IS NULL
    AND reviewed_at IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.player_course_schedules
      WHERE player_course_schedules.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Players and DMs can read class changes"
  ON public.class_change_requests
  FOR SELECT
  TO authenticated
  USING (
    requested_by = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1
      FROM public.profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND lower(trim(profiles.role)) = 'dm'
    )
  );

CREATE POLICY "DMs can update class changes"
  ON public.class_change_requests
  FOR UPDATE
  TO authenticated
  USING (EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE profiles.id = (SELECT auth.uid())
      AND lower(trim(profiles.role)) = 'dm'
  ))
  WITH CHECK (EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE profiles.id = (SELECT auth.uid())
      AND lower(trim(profiles.role)) = 'dm'
  ));

CREATE OR REPLACE FUNCTION public.review_course_change_request(
  p_request_id bigint,
  p_approve boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_request public.class_change_requests%ROWTYPE;
  v_core jsonb;
  v_elective jsonb;
  v_major text;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE profiles.id = auth.uid()
      AND lower(trim(profiles.role)) = 'dm'
  ) THEN
    RAISE EXCEPTION 'Only a DM can review class-change requests.';
  END IF;

  SELECT *
  INTO v_request
  FROM public.class_change_requests
  WHERE id = p_request_id AND status = 'pending'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pending class-change request not found.';
  END IF;

  IF p_approve THEN
    v_core := v_request.requested_schedule -> 'core';
    v_elective := v_request.requested_schedule -> 'elective';
    v_major := v_request.requested_schedule ->> 'major';

    IF jsonb_typeof(v_core) IS DISTINCT FROM 'array'
       OR jsonb_typeof(v_elective) IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'The requested schedule is incomplete.';
    END IF;

    IF jsonb_array_length(v_core) <> 2 OR jsonb_array_length(v_elective) <> 2 THEN
      RAISE EXCEPTION 'The requested schedule must contain two core courses and two electives.';
    END IF;

    IF (SELECT count(DISTINCT value) FROM jsonb_array_elements_text(v_core) AS course(value)) <> 2
       OR EXISTS (
         SELECT 1 FROM jsonb_array_elements_text(v_core) AS course(value)
         WHERE value NOT IN ('herb', 'arcane', 'monster', 'history')
       )
       OR EXISTS (
         SELECT 1 FROM jsonb_array_elements_text(v_elective) AS course(value)
         WHERE value NOT IN ('fae', 'draconic', 'heal', 'alchemy', 'nav', 'duel')
       )
       OR (SELECT count(DISTINCT value) FROM jsonb_array_elements_text(v_elective) AS course(value)) <> 2 THEN
      RAISE EXCEPTION 'The requested schedule contains invalid or duplicate courses.';
    END IF;

    IF v_major IS NULL
       OR (v_major NOT IN ('flight', 'potions')
       AND NOT (v_core ? v_major OR v_elective ? v_major)) THEN
      RAISE EXCEPTION 'The Major Focus must be one of the requested courses.';
    END IF;

    UPDATE public.player_course_schedules
    SET schedule = v_request.requested_schedule,
        updated_at = now()
    WHERE user_id = v_request.requested_by;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'The account schedule for this request no longer exists.';
    END IF;
  END IF;

  UPDATE public.class_change_requests
  SET status = CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
      reviewed_by = auth.uid(),
      reviewed_at = now()
  WHERE id = v_request.id;
END;
$$;

REVOKE ALL ON FUNCTION public.review_course_change_request(bigint, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_course_change_request(bigint, boolean) TO authenticated;

NOTIFY pgrst, 'reload schema';
