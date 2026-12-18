-- Only the DM may add items to player inventories or change them (name, description,
-- quantity, value, picture). Run this once in the Supabase SQL editor; it is safe to run again.
--
-- Players keep reading their items, giving them away and removing them.
-- Gifts, market purchases and brewed potions still reach inventories, because they
-- run inside SECURITY DEFINER functions (gift_inventory_item, buy_market_good,
-- craft_potion) that are not bound by these rules.

DO $$
DECLARE
  v_policy record;
BEGIN
  -- drop every insert and update rule on the table, whatever it was called
  FOR v_policy IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'player_inventories' AND cmd IN ('INSERT', 'UPDATE')
  LOOP
    EXECUTE format('DROP POLICY %I ON public.player_inventories', v_policy.policyname);
  END LOOP;
END
$$;

CREATE POLICY player_inventory_dm_insert
  ON public.player_inventories AS PERMISSIVE
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = (SELECT auth.uid()) AND profiles.role = 'dm'));

CREATE POLICY player_inventory_dm_update
  ON public.player_inventories AS PERMISSIVE
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = (SELECT auth.uid()) AND profiles.role = 'dm'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = (SELECT auth.uid()) AND profiles.role = 'dm'));

-- guards that still hold if a broader rule is added later
CREATE POLICY player_inventory_dm_insert_only
  ON public.player_inventories AS RESTRICTIVE
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = (SELECT auth.uid()) AND profiles.role = 'dm'));

CREATE POLICY player_inventory_dm_update_only
  ON public.player_inventories AS RESTRICTIVE
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = (SELECT auth.uid()) AND profiles.role = 'dm'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = (SELECT auth.uid()) AND profiles.role = 'dm'));
