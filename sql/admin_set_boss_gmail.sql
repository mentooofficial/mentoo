-- =============================================================================
-- Mentoo: ganti akun admin → boss@gmail.com / mentoo2026
-- Jalankan MANUAL di Supabase SQL Editor (aman diulang).
-- =============================================================================
-- Yang dilakukan:
--   1. Membuat akun Authentication boss@gmail.com bila belum ada, atau
--      memperbarui kata sandinya menjadi mentoo2026.
--   2. Mendaftarkan akun itu sebagai satu-satunya baris di admin_users
--      (akun admin lama, termasuk b@gmail.com, dihapus dari daftar admin).
--   3. is_mentoo_admin() / bootstrap_mentoo_admin() hanya untuk boss@gmail.com.
--
-- Login admin setelah ini: email boss@gmail.com , kata sandi mentoo2026
-- Aplikasi juga harus memakai ADMIN_EMAIL = boss@gmail.com (sudah di kode).
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

DO $$
DECLARE
  v_email text := 'boss@gmail.com';
  v_pw    text := 'mentoo2026';
  v_uid   uuid;
  v_exists boolean;
  v_has_pid boolean;
BEGIN
  -- 1) Buat / perbarui akun Auth
  SELECT id INTO v_uid
  FROM auth.users
  WHERE lower(email) = v_email
  ORDER BY created_at
  LIMIT 1;

  IF v_uid IS NULL THEN
    v_uid := gen_random_uuid();
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change, email_change_token_new
    ) VALUES (
      '00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated',
      v_email, extensions.crypt(v_pw, extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(),
      '', '', '', ''
    );
    RAISE NOTICE 'Akun % dibuat (id %).', v_email, v_uid;
  ELSE
    UPDATE auth.users
    SET encrypted_password = extensions.crypt(v_pw, extensions.gen_salt('bf')),
        email_confirmed_at = coalesce(email_confirmed_at, now()),
        updated_at = now()
    WHERE id = v_uid;
    RAISE NOTICE 'Kata sandi % diperbarui (id %).', v_email, v_uid;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'auth' AND table_name = 'identities' AND column_name = 'provider_id'
  ) INTO v_has_pid;

  SELECT EXISTS (
    SELECT 1 FROM auth.identities WHERE user_id = v_uid AND provider = 'email'
  ) INTO v_exists;

  IF NOT v_exists THEN
    IF v_has_pid THEN
      INSERT INTO auth.identities (
        id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at
      ) VALUES (
        gen_random_uuid(), v_uid, v_uid::text, 'email',
        jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', true),
        now(), now(), now()
      );
    ELSE
      INSERT INTO auth.identities (
        id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at
      ) VALUES (
        v_uid::text, v_uid,
        jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', true),
        'email', now(), now(), now()
      );
    END IF;
  END IF;

  -- 2) Hanya boss@gmail.com yang jadi admin
  INSERT INTO public.admin_users (id)
  SELECT v_uid
  WHERE NOT EXISTS (SELECT 1 FROM public.admin_users a WHERE a.id::text = v_uid::text);

  DELETE FROM public.admin_users a
  WHERE a.id::text <> v_uid::text;
END
$$;

-- 3) Fungsi admin hanya untuk boss@gmail.com
CREATE OR REPLACE FUNCTION public.is_mentoo_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_users a
    JOIN auth.users u ON u.id::text = a.id::text
    WHERE a.id::text = auth.uid()::text
      AND lower(u.email) = 'boss@gmail.com'
  );
$$;

REVOKE ALL ON FUNCTION public.is_mentoo_admin() FROM public;
GRANT EXECUTE ON FUNCTION public.is_mentoo_admin() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.bootstrap_mentoo_admin()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN
    RETURN false;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM auth.users WHERE id = uid AND lower(email) = 'boss@gmail.com'
  ) THEN
    RETURN false;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.admin_users WHERE id::text = uid::text) THEN
    INSERT INTO public.admin_users (id) VALUES (uid);
  END IF;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.bootstrap_mentoo_admin() FROM public;
GRANT EXECUTE ON FUNCTION public.bootstrap_mentoo_admin() TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';

-- Cek:
--   select a.id, u.email from public.admin_users a join auth.users u on u.id::text = a.id::text;
-- Login: boss@gmail.com / mentoo2026
