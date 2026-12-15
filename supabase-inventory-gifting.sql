-- Player-to-player gifting of inventory items.
--
-- Run this once in the Supabase SQL editor. Safe to re-run.
--
-- Gifts run inside public.gift_inventory_item(), a SECURITY DEFINER function so it
-- can atomically move an item between two players' inventories (the RLS policies
-- on player_inventories only let a player write their own rows). The function
-- enforces every rule itself:
--   * the sender must own the inventory row being gifted (DMs may gift any row);
--   * owned / stacked items (loot_id not null) are quantity-split, never duplicated:
--     a partial gift decrements the sender's stack, a full gift moves the row;
--   * custom / homebrew items (loot_id null) are moved to the recipient; a DM
--     gifting a custom item hands the recipient a copy instead;
--   * players cannot gift to themselves, or send one stack to a different
--     recipient on the same UTC day (stops repeated-duplication races);
--   * every gift is recorded in public.inventory_gifts for history.

ALTER TABLE public.player_inventories
  ADD COLUMN IF NOT EXISTS gifted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS gifted_at timestamptz;

CREATE TABLE IF NOT EXISTS public.inventory_gifts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  inv_id uuid REFERENCES public.player_inventories(id) ON DELETE SET NULL,
  loot_id text,
  from_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  to_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  quantity integer NOT NULL CHECK (quantity > 0),
  item_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.inventory_gifts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.inventory_gifts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.inventory_gifts TO authenticated;

DROP POLICY IF EXISTS inventory_gifts_participants_read ON public.inventory_gifts;
CREATE POLICY inventory_gifts_participants_read
  ON public.inventory_gifts
  FOR SELECT TO authenticated
  USING (
    from_user_id = (SELECT auth.uid())
    OR to_user_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = (SELECT auth.uid())
        AND lower(trim(profiles.role)) = 'dm'
    )
  );

CREATE INDEX IF NOT EXISTS inventory_gifts_to_user_idx ON public.inventory_gifts (to_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS inventory_gifts_from_inv_idx ON public.inventory_gifts (inv_id);

CREATE OR REPLACE FUNCTION public.gift_inventory_item(
  p_inv_id uuid,
  p_to_user_id uuid,
  p_quantity integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_from uuid := auth.uid();
  v_is_dm boolean;
  v_src public.player_inventories%ROWTYPE;
  v_qty integer;
  v_new_inv_id uuid;
  v_name text;
  v_other_recipient uuid;
BEGIN
  IF v_from IS NULL THEN
    RAISE EXCEPTION 'Sign in before gifting an item.';
  END IF;
  IF p_to_user_id IS NULL THEN
    RAISE EXCEPTION 'Choose a player to receive the item.';
  END IF;
  IF p_quantity IS NULL OR p_quantity < 1 THEN
    RAISE EXCEPTION 'Choose a whole-number quantity of at least one.';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = v_from AND lower(trim(profiles.role)) = 'dm'
  ) INTO v_is_dm;

  IF p_to_user_id = v_from AND NOT v_is_dm THEN
    RAISE EXCEPTION 'You cannot gift an item to yourself.';
  END IF;

  -- Lock the row so two concurrent gifts can never move more than exists.
  SELECT * INTO v_src
  FROM public.player_inventories
  WHERE id = p_inv_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'That inventory item no longer exists.';
  END IF;
  IF v_src.user_id <> v_from AND NOT v_is_dm THEN
    RAISE EXCEPTION 'You can only gift items from your own inventory.';
  END IF;

  v_qty := COALESCE(v_src.quantity, 1);

  IF v_src.loot_id IS NOT NULL AND NOT v_is_dm AND p_quantity > v_qty THEN
    RAISE EXCEPTION 'You only have % of that item.', v_qty;
  END IF;

  IF NOT v_is_dm THEN
    -- A stack can be sent to only one player per UTC day.
    SELECT to_user_id INTO v_other_recipient
    FROM public.inventory_gifts
    WHERE from_user_id = v_from
      AND inv_id = p_inv_id
      AND to_user_id <> p_to_user_id
      AND created_at >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
    LIMIT 1;
    IF v_other_recipient IS NOT NULL THEN
      RAISE EXCEPTION 'You already sent part of this item to another player today.';
    END IF;
  END IF;

  v_name := COALESCE(NULLIF(trim(v_src.item_name), ''), 'Item');

  IF v_src.loot_id IS NOT NULL THEN
    -- Owned / stacked item: split the stack so the total is conserved.
    IF p_quantity >= v_qty THEN
      UPDATE public.player_inventories
      SET user_id = p_to_user_id, gifted_by = v_from, gifted_at = now()
      WHERE id = p_inv_id;
      v_new_inv_id := p_inv_id;
    ELSE
      UPDATE public.player_inventories
      SET quantity = v_qty - p_quantity
      WHERE id = p_inv_id;

      INSERT INTO public.player_inventories (
        user_id, loot_id, item_name, item_description, item_value, quantity, image_url, gifted_by, gifted_at
      ) VALUES (
        p_to_user_id, v_src.loot_id, v_src.item_name, v_src.item_description, v_src.item_value,
        p_quantity, v_src.image_url, v_from, now()
      )
      RETURNING id INTO v_new_inv_id;
    END IF;
  ELSE
    -- Custom / homebrew item: a DM hands out a copy; players move the row.
    IF v_is_dm AND p_to_user_id <> v_from THEN
      INSERT INTO public.player_inventories (
        user_id, loot_id, item_name, item_description, item_value, quantity, image_url, gifted_by, gifted_at
      ) VALUES (
        p_to_user_id, NULL, v_src.item_name, v_src.item_description, v_src.item_value,
        p_quantity, v_src.image_url, v_from, now()
      )
      RETURNING id INTO v_new_inv_id;
    ELSE
      UPDATE public.player_inventories
      SET user_id = p_to_user_id, gifted_by = v_from, gifted_at = now()
      WHERE id = p_inv_id;
      v_new_inv_id = p_inv_id;
    END IF;
  END IF;

  INSERT INTO public.inventory_gifts (inv_id, loot_id, from_user_id, to_user_id, quantity, item_name)
  VALUES (p_inv_id, v_src.loot_id, v_from, p_to_user_id, p_quantity, v_name);

  RETURN jsonb_build_object(
    'inv_id', v_new_inv_id,
    'from_user_id', v_from,
    'to_user_id', p_to_user_id,
    'quantity', p_quantity,
    'item_name', v_name,
    'owned_split', v_src.loot_id IS NOT NULL
  );
END
$$;

REVOKE ALL ON FUNCTION public.gift_inventory_item(uuid, uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gift_inventory_item(uuid, uuid, integer) TO authenticated;

NOTIFY pgrst, 'reload schema';
