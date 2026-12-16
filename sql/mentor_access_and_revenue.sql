-- =============================================================================
-- Mentoo: mentor privacy + wallets + revenue split (jalankan MANUAL di SQL Editor)
-- =============================================================================
-- 1) mentor_users.coins, privacy_accepted_at, privacy_version
-- 2) admin_users.coins
-- 3) mentor_accept_privacy(version) — step 2 after admin verify
-- 4) Helper mentoo_split_mentee_spend(amount, mentor_user_id):
--      30% mentor (floor), sisa ke admin
-- 5) Recreate unlock_mentor_bot / spend_chat_coin with split after deduct
-- 6) Admin verify keeps pending mentors inactive until approved
--
-- Split integer: unlock 50 → mentor 15 + admin 35; chat 1 → mentor 0 + admin 1
-- (jumlah kecil dibulatkan ke bawah untuk mentor).
-- Year-2 3000 coin renewal: hanya teks di privacy policy app (belum ada RPC).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Columns
-- -----------------------------------------------------------------------------
ALTER TABLE public.mentor_users
  ADD COLUMN IF NOT EXISTS coins integer NOT NULL DEFAULT 0 CHECK (coins >= 0);

ALTER TABLE public.mentor_users
  ADD COLUMN IF NOT EXISTS privacy_accepted_at timestamptz;

ALTER TABLE public.mentor_users
  ADD COLUMN IF NOT EXISTS privacy_version text;

ALTER TABLE public.admin_users
  ADD COLUMN IF NOT EXISTS coins integer NOT NULL DEFAULT 0 CHECK (coins >= 0);

-- Mentors may INSERT application only; privacy is set via mentor_accept_privacy
-- after admin verification. Never client-write coins / status / privacy.
REVOKE INSERT, UPDATE ON public.mentor_users FROM authenticated;
GRANT INSERT (
  id, email, full_name, phone, specialist, cv_url
) ON public.mentor_users TO authenticated;
GRANT UPDATE (
  email, full_name, phone, specialist, cv_url
) ON public.mentor_users TO authenticated;
GRANT SELECT, DELETE ON public.mentor_users TO authenticated;

-- -----------------------------------------------------------------------------
-- Privacy accept (step 2 after admin verify)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.mentor_accept_privacy(p_version text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid text := auth.uid()::text;
  v_status text;
  v_verified boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  IF p_version IS NULL OR btrim(p_version) = '' THEN
    RAISE EXCEPTION 'version_required';
  END IF;

  SELECT mu.status, COALESCE(mb.verified, false)
  INTO v_status, v_verified
  FROM public.mentor_users mu
  LEFT JOIN public.mentor_bots mb ON mb.mentor_user_id::text = mu.id::text
  WHERE mu.id::text = v_uid
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'mentor_not_found';
  END IF;

  IF v_status IS DISTINCT FROM 'active' OR v_verified IS NOT TRUE THEN
    RAISE EXCEPTION 'not_verified';
  END IF;

  UPDATE public.mentor_users
  SET
    privacy_accepted_at = now(),
    privacy_version = btrim(p_version),
    updated_date = now()
  WHERE id::text = v_uid;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.mentor_accept_privacy(text) FROM public;
GRANT EXECUTE ON FUNCTION public.mentor_accept_privacy(text) TO authenticated, service_role;

-- Admins may read their wallet; never write coins from the client.
-- (SELECT already granted on admin_users in schema scripts.)

-- -----------------------------------------------------------------------------
-- Revenue split helper (SECURITY DEFINER)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.mentoo_split_mentee_spend(
  p_amount integer,
  p_mentor_user_id text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mentor_share integer;
  v_admin_share integer;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RETURN;
  END IF;

  v_mentor_share := floor(p_amount * 0.30)::integer;
  v_admin_share := p_amount - v_mentor_share;

  IF p_mentor_user_id IS NOT NULL AND btrim(p_mentor_user_id) <> '' AND v_mentor_share > 0 THEN
    UPDATE public.mentor_users
    SET coins = coins + v_mentor_share
    WHERE id::text = p_mentor_user_id;
  END IF;

  IF v_admin_share > 0 THEN
    UPDATE public.admin_users
    SET coins = coins + v_admin_share
    WHERE id = (SELECT a.id FROM public.admin_users a ORDER BY a.created_date ASC LIMIT 1);
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.mentoo_split_mentee_spend(integer, text) FROM public;
GRANT EXECUTE ON FUNCTION public.mentoo_split_mentee_spend(integer, text) TO service_role;

-- -----------------------------------------------------------------------------
-- Unlock mentor (50 coin) + split
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.unlock_mentor_bot(p_bot_id text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid text := auth.uid()::text;
  v_cost integer := 50;
  v_balance integer;
  v_already boolean;
  v_mentor_user_id text;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  IF p_bot_id IS NULL OR btrim(p_bot_id) = '' THEN
    RAISE EXCEPTION 'invalid_bot';
  END IF;

  SELECT b.mentor_user_id::text INTO v_mentor_user_id
  FROM public.mentor_bots b
  WHERE b.id::text = p_bot_id
    AND b.is_active IS TRUE
    AND b.verified IS TRUE;

  IF v_mentor_user_id IS NULL THEN
    RAISE EXCEPTION 'bot_unavailable';
  END IF;

  SELECT m.coins INTO v_balance
  FROM public.mentee_users m
  WHERE m.id::text = uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_a_mentee';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.mentee_users m
    CROSS JOIN LATERAL unnest(coalesce(m.my_mentors, '{}')) AS mid
    WHERE m.id::text = uid AND mid::text = p_bot_id
  ) INTO v_already;

  IF v_already THEN
    RETURN v_balance;
  END IF;

  IF v_balance < v_cost THEN
    RAISE EXCEPTION 'insufficient_coins';
  END IF;

  UPDATE public.mentee_users m
  SET
    coins = m.coins - v_cost,
    my_mentors = coalesce(m.my_mentors, '{}') || ARRAY[
      (SELECT b.id FROM public.mentor_bots b WHERE b.id::text = p_bot_id LIMIT 1)
    ]
  WHERE m.id::text = uid
  RETURNING m.coins INTO v_balance;

  PERFORM public.mentoo_split_mentee_spend(v_cost, v_mentor_user_id);

  RETURN v_balance;
END;
$$;

REVOKE ALL ON FUNCTION public.unlock_mentor_bot(text) FROM public;
GRANT EXECUTE ON FUNCTION public.unlock_mentor_bot(text) TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Chat turn (1 coin) + split
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.spend_chat_coin(p_bot_id text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid text := auth.uid()::text;
  v_cost integer := 1;
  v_balance integer;
  v_unlocked boolean;
  v_mentor_user_id text;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  IF p_bot_id IS NULL OR btrim(p_bot_id) = '' THEN
    RAISE EXCEPTION 'invalid_bot';
  END IF;

  SELECT b.mentor_user_id::text INTO v_mentor_user_id
  FROM public.mentor_bots b
  WHERE b.id::text = p_bot_id;

  IF v_mentor_user_id IS NULL THEN
    RAISE EXCEPTION 'invalid_bot';
  END IF;

  SELECT m.coins INTO v_balance
  FROM public.mentee_users m
  WHERE m.id::text = uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_a_mentee';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.mentee_users m
    CROSS JOIN LATERAL unnest(coalesce(m.my_mentors, '{}')) AS mid
    WHERE m.id::text = uid AND mid::text = p_bot_id
  ) INTO v_unlocked;

  IF NOT v_unlocked THEN
    RAISE EXCEPTION 'mentor_not_unlocked';
  END IF;

  IF v_balance < v_cost THEN
    RAISE EXCEPTION 'insufficient_coins';
  END IF;

  UPDATE public.mentee_users
  SET coins = coins - v_cost
  WHERE id::text = uid
  RETURNING coins INTO v_balance;

  PERFORM public.mentoo_split_mentee_spend(v_cost, v_mentor_user_id);

  RETURN v_balance;
END;
$$;

REVOKE ALL ON FUNCTION public.spend_chat_coin(text) FROM public;
GRANT EXECUTE ON FUNCTION public.spend_chat_coin(text) TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Admin verify / active (text-safe mentor id; drop legacy uuid overloads)
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'admin_set_mentor_verified'
      AND pg_get_function_identity_arguments(p.oid) = 'p_mentor_id uuid, p_verified boolean'
  ) THEN
    DROP FUNCTION public.admin_set_mentor_verified(uuid, boolean);
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.admin_set_mentor_verified(
  p_mentor_id text,
  p_verified boolean
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  updated_bots integer := 0;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_mentoo_admin() THEN
    RAISE EXCEPTION 'not allowed';
  END IF;

  UPDATE public.mentor_bots
  SET
    verified = p_verified,
    is_active = p_verified,
    updated_date = now()
  WHERE mentor_user_id::text = p_mentor_id;
  GET DIAGNOSTICS updated_bots = ROW_COUNT;

  IF updated_bots = 0 THEN
    RETURN false;
  END IF;

  UPDATE public.mentor_users
  SET
    status = CASE WHEN p_verified THEN 'active' ELSE 'pending' END,
    updated_date = now()
  WHERE id::text = p_mentor_id;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_mentor_verified(text, boolean) FROM public;
GRANT EXECUTE ON FUNCTION public.admin_set_mentor_verified(text, boolean) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_set_mentor_active(
  p_mentor_id text,
  p_active boolean
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  updated_users integer := 0;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_mentoo_admin() THEN
    RAISE EXCEPTION 'not allowed';
  END IF;

  UPDATE public.mentor_users
  SET
    status = CASE WHEN p_active THEN 'active' ELSE 'inactive' END,
    updated_date = now()
  WHERE id::text = p_mentor_id;
  GET DIAGNOSTICS updated_users = ROW_COUNT;

  IF updated_users = 0 THEN
    RETURN false;
  END IF;

  UPDATE public.mentor_bots
  SET
    is_active = p_active,
    verified = p_active,
    updated_date = now()
  WHERE mentor_user_id::text = p_mentor_id;

  RETURN true;
END;
$$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'admin_set_mentor_active'
      AND pg_get_function_identity_arguments(p.oid) = 'p_mentor_id uuid, p_active boolean'
  ) THEN
    DROP FUNCTION public.admin_set_mentor_active(uuid, boolean);
  END IF;
END
$$;

REVOKE ALL ON FUNCTION public.admin_set_mentor_active(text, boolean) FROM public;
GRANT EXECUTE ON FUNCTION public.admin_set_mentor_active(text, boolean) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
