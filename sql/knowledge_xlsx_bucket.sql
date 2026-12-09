-- =============================================================================
-- Mentoo: Twin Vault menerima berkas Excel (xlsx) selain PDF / DOCX
-- Jalankan MANUAL di Supabase SQL Editor (aman diulang).
-- =============================================================================
-- Bucket "mentor-knowledge" sebelumnya hanya mengizinkan PDF/DOCX/DOC. Tanpa
-- file ini, upload .xlsx ditolak oleh Storage. Batas ukuran tetap 10 MB per berkas.
-- Batas jumlah (maksimal 10 entri per mentor) tetap dijaga trigger knowledge_limit.
--
-- Penghapusan berkas lama (saat entri diubah/dihapus, atau profil mentor dihapus)
-- dilakukan oleh aplikasi lewat Storage API, bukan lewat SQL, karena menghapus baris
-- storage.objects dengan SQL hanya membuang metadata dan TIDAK membebaskan ruang.
-- =============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'mentor-knowledge',
  'mentor-knowledge',
  false,
  10485760,
  ARRAY[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- -----------------------------------------------------------------------------
-- Opsional (jalankan terpisah): daftar berkas yatim, yaitu ada di bucket tetapi
-- tidak dipakai entri knowledge mana pun. Hapus lewat Dashboard > Storage
-- (bukan lewat DELETE SQL) agar ruang benar-benar bebas.
-- -----------------------------------------------------------------------------
--   select o.name, round((o.metadata->>'size')::numeric / 1048576, 2) as mb, o.created_at
--   from storage.objects o
--   where o.bucket_id = 'mentor-knowledge'
--     and not exists (select 1 from public.knowledge k where k.file_url = o.name)
--   order by o.created_at;
