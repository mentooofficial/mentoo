-- =============================================================================
-- Mentoo: admin mengatur aktif/nonaktif + verifikasi Mentor AI (jalankan MANUAL)
-- =============================================================================
-- Mentee hanya melihat bot dengan is_active=true AND verified=true.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.admin_set_mentor_active(
  p_mentor_id uuid,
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
  WHERE id = p_mentor_id;
  GET DIAGNOSTICS updated_users = ROW_COUNT;

  IF updated_users = 0 THEN
    RETURN false;
  END IF;

  -- Aktif = tampil di mentee; nonaktif = sembunyikan (cabut verified juga).
  UPDATE public.mentor_bots
  SET
    is_active = p_active,
    verified = p_active,
    updated_date = now()
  WHERE mentor_user_id = p_mentor_id;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_mentor_active(uuid, boolean) FROM public;
GRANT EXECUTE ON FUNCTION public.admin_set_mentor_active(uuid, boolean) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_set_mentor_verified(
  p_mentor_id uuid,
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
  WHERE mentor_user_id = p_mentor_id;
  GET DIAGNOSTICS updated_bots = ROW_COUNT;

  IF updated_bots = 0 THEN
    RETURN false;
  END IF;

  UPDATE public.mentor_users
  SET
    status = CASE WHEN p_verified THEN 'active' ELSE 'inactive' END,
    updated_date = now()
  WHERE id = p_mentor_id;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_mentor_verified(uuid, boolean) FROM public;
GRANT EXECUTE ON FUNCTION public.admin_set_mentor_verified(uuid, boolean) TO authenticated, service_role;

-- Cek cepat:
--   select id, full_name, status from public.mentor_users;
--   select name, verified, is_active from public.mentor_bots;
