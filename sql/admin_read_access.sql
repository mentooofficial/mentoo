-- =============================================================================
-- Mentoo: akses baca Admin untuk daftar mentor (jalankan MANUAL di SQL Editor)
-- =============================================================================
-- Masalah: RLS mentor_users / mentor_bots hanya mengizinkan baca baris sendiri,
-- jadi dashboard /admin kosong meskipun sudah ada mentor terdaftar.
--
-- Solusi: tabel admin_users + policy SELECT untuk admin.
-- Setelah skrip ini, DAFTARKAN akun admin Anda (ganti email di bagian bawah).
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.admin_users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_date timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.admin_users TO authenticated;
GRANT ALL ON public.admin_users TO service_role;

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can read admin_users" ON public.admin_users;
CREATE POLICY "Admins can read admin_users"
  ON public.admin_users FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = id);

CREATE OR REPLACE FUNCTION public.is_mentoo_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admin_users WHERE id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.is_mentoo_admin() FROM public;
GRANT EXECUTE ON FUNCTION public.is_mentoo_admin() TO authenticated, service_role;

-- Baca semua mentor (OR dengan policy "own row" yang sudah ada)
DROP POLICY IF EXISTS "Admins can read all mentor users" ON public.mentor_users;
CREATE POLICY "Admins can read all mentor users"
  ON public.mentor_users FOR SELECT TO authenticated
  USING (public.is_mentoo_admin());

DROP POLICY IF EXISTS "Admins can read all mentor bots" ON public.mentor_bots;
CREATE POLICY "Admins can read all mentor bots"
  ON public.mentor_bots FOR SELECT TO authenticated
  USING (public.is_mentoo_admin());

-- Opsional: admin lihat jumlah mentee
DROP POLICY IF EXISTS "Admins can read all mentee users" ON public.mentee_users;
CREATE POLICY "Admins can read all mentee users"
  ON public.mentee_users FOR SELECT TO authenticated
  USING (public.is_mentoo_admin());

-- Bootstrap: akun yang memanggil RPC ini jadi admin HANYA jika admin_users masih kosong.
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
  IF EXISTS (SELECT 1 FROM public.admin_users WHERE id = uid) THEN
    RETURN true;
  END IF;
  IF EXISTS (SELECT 1 FROM public.admin_users) THEN
    RETURN false;
  END IF;
  INSERT INTO public.admin_users (id) VALUES (uid);
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.bootstrap_mentoo_admin() FROM public;
GRANT EXECUTE ON FUNCTION public.bootstrap_mentoo_admin() TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- WAJIB jika bootstrap tidak dipakai: daftarkan email akun admin Anda.
-- Ganti email di bawah, lalu jalankan INSERT ini di SQL Editor (boleh sendirian).
-- -----------------------------------------------------------------------------
-- INSERT INTO public.admin_users (id)
-- SELECT id FROM auth.users WHERE lower(email) = lower('email.anda@contoh.com')
-- ON CONFLICT (id) DO NOTHING;
--
-- Cek:
--   select a.id, u.email from public.admin_users a join auth.users u on u.id = a.id;

