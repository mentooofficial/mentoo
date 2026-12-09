-- =============================================================================
-- Mentoo: tabel `knowledge` untuk Twin Vault (jalankan MANUAL di SQL Editor)
-- =============================================================================
-- Menggantikan `mentor_knowledge` (jika masih ada) dengan skema Knowledge_export.
--
-- Kolom:
--   mentor_bot_id   → FK ke mentor_bots.id
--   title           → judul dokumen
--   type            → jenis sumber: file | text (CSV saat ini semua "file")
--   content         → teks diketik langsung (boleh kosong untuk type=file)
--   file_url        → path file di storage (PDF/DOCX)
--   extracted_text  → JSON {"text_content":"..."} yang dibaca bot
--   is_enabled      → apakah dokumen aktif dipakai bot
--   created_date / updated_date
--
-- Storage bucket: mentor-knowledge (private), folder = auth.uid()
-- Batas: maksimal 10 entri per mentor_bot_id
--
-- Catatan: JANGAN pakai DROP TRIGGER ... ON public.knowledge sebelum tabel ada —
-- di Postgres itu error 42P01 meski IF EXISTS (IF EXISTS hanya untuk nama trigger).
-- =============================================================================

-- Pastikan fungsi updated_date ada (dari mentoo_schema_v2); buat ulang jika perlu.
CREATE OR REPLACE FUNCTION public.set_updated_date()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_date = now();
  RETURN NEW;
END;
$$;

-- Hapus tabel lama/baru via CASCADE (ikut menghapus trigger & policy tabel itu).
-- Jangan DROP TRIGGER pada tabel yang belum ada.
DROP TABLE IF EXISTS public.mentor_knowledge CASCADE;
DROP TABLE IF EXISTS public.knowledge CASCADE;
DROP FUNCTION IF EXISTS public.enforce_mentor_knowledge_limit();
DROP FUNCTION IF EXISTS public.enforce_knowledge_limit();

CREATE TABLE public.knowledge (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mentor_bot_id uuid NOT NULL REFERENCES public.mentor_bots(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  type text NOT NULL DEFAULT 'file' CHECK (type IN ('file', 'text')),
  content text NOT NULL DEFAULT '' CHECK (char_length(content) <= 20000),
  file_url text CHECK (file_url IS NULL OR char_length(file_url) <= 2000),
  extracted_text jsonb NOT NULL DEFAULT '{"text_content":""}'::jsonb
    CHECK (jsonb_typeof(extracted_text) = 'object'),
  is_enabled boolean NOT NULL DEFAULT true,
  created_date timestamptz NOT NULL DEFAULT now(),
  updated_date timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT knowledge_file_or_text CHECK (
    (type = 'text' AND char_length(btrim(content)) >= 1)
    OR (type = 'file' AND file_url IS NOT NULL AND char_length(btrim(file_url)) >= 1)
  )
);

CREATE INDEX knowledge_mentor_bot_id_idx
  ON public.knowledge (mentor_bot_id, created_date);

CREATE INDEX knowledge_enabled_idx
  ON public.knowledge (mentor_bot_id)
  WHERE is_enabled;

CREATE TRIGGER knowledge_set_updated_date
  BEFORE UPDATE ON public.knowledge
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_date();

CREATE OR REPLACE FUNCTION public.enforce_knowledge_limit()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF (
    SELECT count(*) FROM public.knowledge WHERE mentor_bot_id = NEW.mentor_bot_id
  ) >= 10 THEN
    RAISE EXCEPTION 'knowledge_limit' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER knowledge_limit
  BEFORE INSERT ON public.knowledge
  FOR EACH ROW EXECUTE FUNCTION public.enforce_knowledge_limit();

GRANT SELECT, INSERT, UPDATE, DELETE ON public.knowledge TO authenticated;
GRANT ALL ON public.knowledge TO service_role;

ALTER TABLE public.knowledge ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Mentors can read their bot knowledge"
  ON public.knowledge FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.mentor_bots b
      WHERE b.id = mentor_bot_id AND b.mentor_user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Mentors can add their bot knowledge"
  ON public.knowledge FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.mentor_bots b
      WHERE b.id = mentor_bot_id AND b.mentor_user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Mentors can update their bot knowledge"
  ON public.knowledge FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.mentor_bots b
      WHERE b.id = mentor_bot_id AND b.mentor_user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.mentor_bots b
      WHERE b.id = mentor_bot_id AND b.mentor_user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Mentors can delete their bot knowledge"
  ON public.knowledge FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.mentor_bots b
      WHERE b.id = mentor_bot_id AND b.mentor_user_id = (SELECT auth.uid())
    )
  );

-- Bucket private untuk PDF/DOCX Twin Vault
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'mentor-knowledge',
  'mentor-knowledge',
  false,
  10485760,
  ARRAY[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Mentors can read their knowledge files" ON storage.objects;
DROP POLICY IF EXISTS "Mentors can upload their knowledge files" ON storage.objects;
DROP POLICY IF EXISTS "Mentors can replace their knowledge files" ON storage.objects;
DROP POLICY IF EXISTS "Mentors can delete their knowledge files" ON storage.objects;

CREATE POLICY "Mentors can read their knowledge files" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'mentor-knowledge'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "Mentors can upload their knowledge files" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'mentor-knowledge'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "Mentors can replace their knowledge files" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'mentor-knowledge'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'mentor-knowledge'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "Mentors can delete their knowledge files" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'mentor-knowledge'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

-- Cek opsional setelah run:
--   select to_regclass('public.knowledge');
