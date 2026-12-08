-- Elthizar course schedules saved on player character records.
ALTER TABLE public.characters
  ADD COLUMN IF NOT EXISTS course_schedule jsonb;

DROP POLICY IF EXISTS "characters_update_own_course_schedule" ON public.characters;
CREATE POLICY "characters_update_own_course_schedule"
  ON public.characters
  FOR UPDATE
  TO authenticated
  USING (
    lower(id::text) = lower(split_part(coalesce(auth.jwt() ->> 'email', ''), '@', 1))
    OR EXISTS (
      SELECT 1
      FROM public.profiles
      WHERE profiles.id = auth.uid()
        AND profiles.role = 'dm'
    )
  )
  WITH CHECK (
    lower(id::text) = lower(split_part(coalesce(auth.jwt() ->> 'email', ''), '@', 1))
    OR EXISTS (
      SELECT 1
      FROM public.profiles
      WHERE profiles.id = auth.uid()
        AND profiles.role = 'dm'
    )
  );
