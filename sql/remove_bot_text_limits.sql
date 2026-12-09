-- =============================================================================
-- Mentoo: hapus batas panjang kolom prompt & personality pada mentor_bots
-- Jalankan MANUAL di Supabase SQL Editor (aman diulang).
-- Kolom bertipe text, jadi tanpa constraint CHECK panjangnya tidak dibatasi.
-- =============================================================================

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.mentor_bots'::regclass
      AND contype = 'c'
      AND (
        pg_get_constraintdef(oid) ILIKE '%char_length(prompt)%'
        OR pg_get_constraintdef(oid) ILIKE '%char_length(personality)%'
      )
  LOOP
    EXECUTE format('ALTER TABLE public.mentor_bots DROP CONSTRAINT IF EXISTS %I', r.conname);
  END LOOP;
END
$$;

NOTIFY pgrst, 'reload schema';

-- Cek (jalankan terpisah):
--   select conname, pg_get_constraintdef(oid)
--   from pg_constraint
--   where conrelid = 'public.mentor_bots'::regclass and contype = 'c';
