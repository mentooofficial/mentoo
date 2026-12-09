-- =============================================================================
-- Mentoo: foto profil mentor (storage) + ganti kata sandi dengan izin admin
-- Jalankan MANUAL di Supabase SQL Editor (seluruh file, aman diulang).
-- =============================================================================
-- 1) Bucket publik "mentor-photos" untuk foto profil mentor (maks 2 MB, JPG/PNG/WebP)
--    + policy: mentor hanya boleh mengelola file di folder miliknya (folder = id akun).
--    Foto lama dihapus oleh aplikasi saat foto diganti (lihat src/lib/mentor-photo.ts).
-- 2) Tabel mentor_password_requests: mentor meminta izin, admin menyetujui/menolak.
-- 3) Fungsi (RPC):
--      mentor_request_password_change(p_reason)   mentor -> buat permintaan
--      mentor_cancel_password_request()           mentor -> batalkan permintaan menunggu
--      admin_decide_password_request(id, setuju)  admin  -> setujui / tolak
--      mentor_set_new_password(p_new_password)    mentor -> pasang sandi baru
--                                                 (hanya bila ada permintaan DISETUJUI)
--
-- Kata sandi TIDAK disimpan sebagai teks. mentor_set_new_password menyimpan HASH
-- bcrypt di auth.users.encrypted_password (tempat sandi akun disimpan oleh Supabase
-- Auth), sehingga hash sandi lama langsung tertimpa dan hilang. Sandi asli tidak
-- pernah ditulis ke tabel mana pun.
--
-- Catatan: agar mentor TIDAK bisa melewati izin admin lewat API Auth langsung,
-- jalankan juga sql/mentor_password_lock.sql (opsional).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1) Bucket foto profil + policy
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'mentor-photos',
  'mentor-photos',
  true,
  2097152,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Mentors can list their own photos" ON storage.objects;
DROP POLICY IF EXISTS "Mentors can upload their own photos" ON storage.objects;
DROP POLICY IF EXISTS "Mentors can replace their own photos" ON storage.objects;
DROP POLICY IF EXISTS "Mentors can delete their own photos" ON storage.objects;

CREATE POLICY "Mentors can list their own photos" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'mentor-photos'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "Mentors can upload their own photos" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'mentor-photos'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "Mentors can replace their own photos" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'mentor-photos'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'mentor-photos'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "Mentors can delete their own photos" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'mentor-photos'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

-- -----------------------------------------------------------------------------
-- 2) Tabel permintaan ganti kata sandi
--    Tipe kolom mentor_user_id mengikuti mentor_users.id (uuid atau text).
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_type text;
BEGIN
  SELECT CASE WHEN data_type = 'uuid' THEN 'uuid' ELSE 'text' END
    INTO v_type
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'mentor_users' AND column_name = 'id';

  IF v_type IS NULL THEN
    RAISE EXCEPTION 'Tabel public.mentor_users belum ada.';
  END IF;

  EXECUTE format($f$
    CREATE TABLE IF NOT EXISTS public.mentor_password_requests (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      mentor_user_id %s NOT NULL REFERENCES public.mentor_users(id) ON DELETE CASCADE,
      status text NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'rejected', 'used', 'cancelled')),
      reason text CHECK (reason IS NULL OR char_length(reason) <= 300),
      requested_date timestamptz NOT NULL DEFAULT now(),
      decided_date timestamptz,
      decided_by text,
      used_date timestamptz
    )
  $f$, v_type);
END
$$;

CREATE INDEX IF NOT EXISTS mentor_password_requests_mentor_idx
  ON public.mentor_password_requests (mentor_user_id, requested_date DESC);

-- satu permintaan "terbuka" (menunggu/disetujui) per mentor
CREATE UNIQUE INDEX IF NOT EXISTS mentor_password_requests_open_idx
  ON public.mentor_password_requests (mentor_user_id)
  WHERE status IN ('pending', 'approved');

GRANT SELECT ON public.mentor_password_requests TO authenticated;
GRANT ALL ON public.mentor_password_requests TO service_role;

ALTER TABLE public.mentor_password_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Mentors can read their password requests" ON public.mentor_password_requests;
CREATE POLICY "Mentors can read their password requests"
  ON public.mentor_password_requests FOR SELECT TO authenticated
  USING (mentor_user_id::text = (SELECT auth.uid())::text);

DROP POLICY IF EXISTS "Admins can read all password requests" ON public.mentor_password_requests;
CREATE POLICY "Admins can read all password requests"
  ON public.mentor_password_requests FOR SELECT TO authenticated
  USING (public.is_mentoo_admin());

-- tabel hanya bisa diubah lewat fungsi di bawah (tidak ada grant INSERT/UPDATE)

-- -----------------------------------------------------------------------------
-- 3) Fungsi
-- -----------------------------------------------------------------------------
-- Mentor mengajukan permintaan ganti kata sandi
CREATE OR REPLACE FUNCTION public.mentor_request_password_change(p_reason text DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid text := auth.uid()::text;
  rid uuid;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'not allowed';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.mentor_password_requests
    WHERE mentor_user_id::text = uid AND status IN ('pending', 'approved')
  ) THEN
    RAISE EXCEPTION 'request_exists';
  END IF;

  INSERT INTO public.mentor_password_requests (mentor_user_id, reason)
  SELECT m.id, nullif(left(btrim(coalesce(p_reason, '')), 300), '')
  FROM public.mentor_users m
  WHERE m.id::text = uid
  RETURNING id INTO rid;

  IF rid IS NULL THEN
    RAISE EXCEPTION 'not a mentor';
  END IF;
  RETURN rid;
END;
$$;

REVOKE ALL ON FUNCTION public.mentor_request_password_change(text) FROM public;
GRANT EXECUTE ON FUNCTION public.mentor_request_password_change(text) TO authenticated, service_role;

-- Mentor membatalkan permintaan yang masih menunggu
CREATE OR REPLACE FUNCTION public.mentor_cancel_password_request()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid text := auth.uid()::text;
  n integer := 0;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'not allowed';
  END IF;

  UPDATE public.mentor_password_requests
  SET status = 'cancelled', decided_date = now()
  WHERE mentor_user_id::text = uid AND status = 'pending';
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n > 0;
END;
$$;

REVOKE ALL ON FUNCTION public.mentor_cancel_password_request() FROM public;
GRANT EXECUTE ON FUNCTION public.mentor_cancel_password_request() TO authenticated, service_role;

-- Admin menyetujui / menolak
CREATE OR REPLACE FUNCTION public.admin_decide_password_request(
  p_request_id uuid,
  p_approve boolean
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  n integer := 0;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_mentoo_admin() THEN
    RAISE EXCEPTION 'not allowed';
  END IF;

  UPDATE public.mentor_password_requests
  SET status = CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
      decided_date = now(),
      decided_by = auth.uid()::text
  WHERE id = p_request_id AND status = 'pending';
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n > 0;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_decide_password_request(uuid, boolean) FROM public;
GRANT EXECUTE ON FUNCTION public.admin_decide_password_request(uuid, boolean) TO authenticated, service_role;

-- Mentor memasang sandi baru (hanya bila permintaan sudah disetujui admin)
-- Hash sandi lama di auth.users langsung tertimpa hash sandi baru.
CREATE OR REPLACE FUNCTION public.mentor_set_new_password(p_new_password text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  uid uuid := auth.uid();
  rid uuid;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'not allowed';
  END IF;

  IF p_new_password IS NULL
     OR char_length(p_new_password) < 8
     OR char_length(p_new_password) > 72 THEN
    RAISE EXCEPTION 'invalid_password';
  END IF;

  SELECT r.id INTO rid
  FROM public.mentor_password_requests r
  WHERE r.mentor_user_id::text = uid::text AND r.status = 'approved'
  ORDER BY r.requested_date DESC
  LIMIT 1
  FOR UPDATE;

  IF rid IS NULL THEN
    RAISE EXCEPTION 'not_approved';
  END IF;

  -- tanda untuk trigger opsional sql/mentor_password_lock.sql
  PERFORM set_config('mentoo.password_change', 'on', true);

  UPDATE auth.users
  SET encrypted_password = crypt(p_new_password, gen_salt('bf')),
      updated_at = now()
  WHERE id = uid;

  UPDATE public.mentor_password_requests
  SET status = 'used', used_date = now()
  WHERE id = rid;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.mentor_set_new_password(text) FROM public;
GRANT EXECUTE ON FUNCTION public.mentor_set_new_password(text) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';

-- Cek (jalankan terpisah):
--   select id, public, file_size_limit from storage.buckets where id = 'mentor-photos';
--   select * from public.mentor_password_requests order by requested_date desc;
