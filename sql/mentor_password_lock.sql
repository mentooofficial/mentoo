-- =============================================================================
-- Mentoo (OPSIONAL): kunci ganti kata sandi mentor lewat API Auth
-- Jalankan MANUAL di Supabase SQL Editor, SETELAH sql/mentor_photo_and_password.sql.
-- =============================================================================
-- Tanpa file ini, izin admin hanya dijaga oleh aplikasi dan fungsi
-- mentor_set_new_password. Seorang mentor yang paham teknis masih bisa memanggil
-- API Auth Supabase (updateUser) langsung untuk mengganti sandinya sendiri.
--
-- Trigger ini menolak perubahan kolom encrypted_password pada akun MENTOR bila
-- perubahan datang dari layanan Auth (role supabase_auth_admin) dan tidak lewat
-- fungsi mentor_set_new_password. Akibatnya:
--   * Ganti sandi mentor hanya bisa lewat permintaan yang disetujui admin.
--   * "Lupa kata sandi" lewat email untuk akun mentor juga ikut ditolak
--     (mentor harus meminta izin admin).
--   * Perubahan lewat SQL Editor (mis. sql/mentor_login_accounts.sql) tetap bisa.
--   * Akun mentee dan admin tidak terpengaruh.
--
-- Untuk membatalkan: DROP TRIGGER mentoo_guard_mentor_password ON auth.users;
-- Jika CREATE TRIGGER gagal karena hak akses, lewati file ini (fitur tetap jalan).
-- =============================================================================

CREATE OR REPLACE FUNCTION public.mentoo_guard_mentor_password()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.encrypted_password IS DISTINCT FROM OLD.encrypted_password
     AND session_user = 'supabase_auth_admin'
     AND coalesce(current_setting('mentoo.password_change', true), '') <> 'on'
     AND EXISTS (SELECT 1 FROM public.mentor_users m WHERE m.id::text = NEW.id::text)
  THEN
    RAISE EXCEPTION 'Mentor harus meminta izin admin untuk mengganti kata sandi.'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS mentoo_guard_mentor_password ON auth.users;
CREATE TRIGGER mentoo_guard_mentor_password
  BEFORE UPDATE OF encrypted_password ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.mentoo_guard_mentor_password();
