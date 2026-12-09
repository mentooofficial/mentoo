-- =============================================================================
-- Mentoo: pasang kembali RELASI (foreign key) antar tabel + format ID otomatis
-- Jalankan MANUAL di Supabase SQL Editor, SETELAH uuid_to_text.sql.
-- =============================================================================
-- TIDAK mengubah / menghapus data. Yang dilakukan:
--   A. Diagnostik (SELECT saja) -> lihat apakah ID antar tabel sudah nyambung.
--   B. Tambah FK dengan NOT VALID: baris lama TIDAK diperiksa/diubah, hanya
--      baris baru yang divalidasi. Lalu coba VALIDATE; yang gagal hanya
--      diberi NOTICE (tidak dibatalkan, data tidak disentuh).
--   C. ID otomatis berikutnya mengikuti format ID yang sudah ada
--      (prefix + angka + panjang nol di depan, mis. M-0007 -> M-0008, 12 -> 13).
--   D. Reload cache PostgREST supaya relasi terbaca aplikasi.
--
-- Relasi:
--   mentor_bots.mentor_user_id   -> mentor_users.id
--   chat_sessions.mentee_id      -> mentee_users.id
--   chat_sessions.mentor_bot_id  -> mentor_bots.id
--   chat_messages.session_id     -> chat_sessions.id
--   knowledge.mentor_bot_id      -> mentor_bots.id
-- mentee_users.id / mentor_users.id / admin_users.id TIDAK diberi FK ke
-- auth.users dan tidak diberi default: isinya dikirim aplikasi dari akun login.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- A) DIAGNOSTIK (jalankan dulu, baca hasilnya; semua kolom "orphan" harus 0)
-- -----------------------------------------------------------------------------
-- Tipe kolom harus text semua:
--   SELECT table_name, column_name, data_type FROM information_schema.columns
--   WHERE table_schema='public' AND column_name IN
--     ('id','mentor_user_id','mentee_id','mentor_bot_id','session_id')
--   ORDER BY table_name, column_name;
--
-- Baris yatim (orphan) per relasi:
--   SELECT 'mentor_bots.mentor_user_id' AS relasi, count(*) AS orphan
--     FROM public.mentor_bots b LEFT JOIN public.mentor_users u ON u.id = b.mentor_user_id
--     WHERE u.id IS NULL
--   UNION ALL SELECT 'chat_sessions.mentee_id', count(*)
--     FROM public.chat_sessions s LEFT JOIN public.mentee_users m ON m.id = s.mentee_id
--     WHERE m.id IS NULL
--   UNION ALL SELECT 'chat_sessions.mentor_bot_id', count(*)
--     FROM public.chat_sessions s LEFT JOIN public.mentor_bots b ON b.id = s.mentor_bot_id
--     WHERE b.id IS NULL
--   UNION ALL SELECT 'chat_messages.session_id', count(*)
--     FROM public.chat_messages c LEFT JOIN public.chat_sessions s ON s.id = c.session_id
--     WHERE s.id IS NULL
--   UNION ALL SELECT 'knowledge.mentor_bot_id', count(*)
--     FROM public.knowledge k LEFT JOIN public.mentor_bots b ON b.id = k.mentor_bot_id
--     WHERE b.id IS NULL;
--
-- Contoh ID yang ada (untuk memastikan formatnya):
--   SELECT 'mentor_users' t, id FROM public.mentor_users LIMIT 3;
--   SELECT 'mentor_bots', id FROM public.mentor_bots LIMIT 3;
--   SELECT 'chat_sessions', id FROM public.chat_sessions LIMIT 3;

-- -----------------------------------------------------------------------------
-- B) Tambah foreign key (NOT VALID = data lama tidak disentuh)
-- -----------------------------------------------------------------------------
BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mentor_bots_mentor_user_id_fkey'
                 AND conrelid = 'public.mentor_bots'::regclass) THEN
    ALTER TABLE public.mentor_bots
      ADD CONSTRAINT mentor_bots_mentor_user_id_fkey
      FOREIGN KEY (mentor_user_id) REFERENCES public.mentor_users(id)
      ON DELETE CASCADE NOT VALID;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chat_sessions_mentee_id_fkey'
                 AND conrelid = 'public.chat_sessions'::regclass) THEN
    ALTER TABLE public.chat_sessions
      ADD CONSTRAINT chat_sessions_mentee_id_fkey
      FOREIGN KEY (mentee_id) REFERENCES public.mentee_users(id)
      ON DELETE CASCADE NOT VALID;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chat_sessions_mentor_bot_id_fkey'
                 AND conrelid = 'public.chat_sessions'::regclass) THEN
    ALTER TABLE public.chat_sessions
      ADD CONSTRAINT chat_sessions_mentor_bot_id_fkey
      FOREIGN KEY (mentor_bot_id) REFERENCES public.mentor_bots(id)
      ON DELETE CASCADE NOT VALID;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chat_messages_session_id_fkey'
                 AND conrelid = 'public.chat_messages'::regclass) THEN
    ALTER TABLE public.chat_messages
      ADD CONSTRAINT chat_messages_session_id_fkey
      FOREIGN KEY (session_id) REFERENCES public.chat_sessions(id)
      ON DELETE CASCADE NOT VALID;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'knowledge_mentor_bot_id_fkey'
                 AND conrelid = 'public.knowledge'::regclass) THEN
    ALTER TABLE public.knowledge
      ADD CONSTRAINT knowledge_mentor_bot_id_fkey
      FOREIGN KEY (mentor_bot_id) REFERENCES public.mentor_bots(id)
      ON DELETE CASCADE NOT VALID;
  END IF;
END
$$;

COMMIT;

-- Coba validasi data lama. Jika ada baris yatim, hanya muncul NOTICE
-- (relasi tetap aktif untuk data baru; data lama tidak diubah).
DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT conrelid::regclass AS tbl, conname
    FROM pg_constraint
    WHERE contype = 'f'
      AND NOT convalidated
      AND conname IN (
        'mentor_bots_mentor_user_id_fkey',
        'chat_sessions_mentee_id_fkey',
        'chat_sessions_mentor_bot_id_fkey',
        'chat_messages_session_id_fkey',
        'knowledge_mentor_bot_id_fkey'
      )
  LOOP
    BEGIN
      EXECUTE format('ALTER TABLE %s VALIDATE CONSTRAINT %I', c.tbl, c.conname);
    EXCEPTION WHEN foreign_key_violation THEN
      RAISE NOTICE 'Belum tervalidasi (ada ID yatim di data lama): % pada %', c.conname, c.tbl;
    END;
  END LOOP;
END
$$;

-- -----------------------------------------------------------------------------
-- C) ID otomatis mengikuti format ID yang sudah ada
-- -----------------------------------------------------------------------------
-- Cara kerja: ambil baris terbaru -> pisahkan prefix & angka di ujung ID
-- (mis. 'MNT-0007' -> 'MNT-' + '0007'), cari angka terbesar dengan prefix itu,
-- lalu +1 dengan panjang nol yang sama. Kalau ID terbaru berformat uuid, pakai
-- uuid baru. Kalau tabel kosong, mulai dari '1'.
CREATE OR REPLACE FUNCTION public.mentoo_next_id(p_table text, p_column text DEFAULT 'id')
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  last_id text;
  m text[];
  pfx text;
  digits text;
  next_num numeric;
  candidate text;
BEGIN
  IF p_table NOT IN ('mentor_bots', 'chat_sessions', 'chat_messages', 'knowledge') THEN
    RAISE EXCEPTION 'mentoo_next_id: tabel % tidak diizinkan', p_table;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('mentoo_next_id:' || p_table));

  EXECUTE format(
    'SELECT %1$I FROM public.%2$I ORDER BY created_date DESC, %1$I DESC LIMIT 1',
    p_column, p_table
  ) INTO last_id;

  IF last_id IS NULL THEN
    RETURN '1';
  END IF;

  IF last_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN gen_random_uuid()::text;
  END IF;

  m := regexp_match(last_id, '^(.*?)([0-9]+)$');
  IF m IS NULL THEN
    -- ID terbaru tidak berakhiran angka: tambahkan penghitung sederhana
    RETURN last_id || '-1';
  END IF;

  pfx := m[1];
  digits := m[2];

  EXECUTE format(
    'SELECT coalesce(max(substr(%1$I, length($1) + 1)::numeric), 0) + 1
       FROM public.%2$I
      WHERE left(%1$I, length($1)) = $1
        AND substr(%1$I, length($1) + 1) ~ ''^[0-9]+$''',
    p_column, p_table
  ) INTO next_num USING pfx;

  candidate := pfx || lpad(next_num::text, length(digits), '0');
  RETURN candidate;
END;
$$;

REVOKE ALL ON FUNCTION public.mentoo_next_id(text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.mentoo_next_id(text, text) TO authenticated, service_role;

ALTER TABLE public.mentor_bots    ALTER COLUMN id SET DEFAULT public.mentoo_next_id('mentor_bots', 'id');
ALTER TABLE public.chat_sessions  ALTER COLUMN id SET DEFAULT public.mentoo_next_id('chat_sessions', 'id');
ALTER TABLE public.chat_messages  ALTER COLUMN id SET DEFAULT public.mentoo_next_id('chat_messages', 'id');
ALTER TABLE public.knowledge      ALTER COLUMN id SET DEFAULT public.mentoo_next_id('knowledge', 'id');

-- -----------------------------------------------------------------------------
-- D) Muat ulang cache relasi API (wajib agar join bersarang di aplikasi jalan)
-- -----------------------------------------------------------------------------
NOTIFY pgrst, 'reload schema';

-- Cek akhir (opsional):
--   SELECT conrelid::regclass AS tabel, conname, convalidated
--   FROM pg_constraint WHERE contype = 'f' AND connamespace = 'public'::regnamespace
--   ORDER BY 1, 2;
--   SELECT public.mentoo_next_id('mentor_bots');   -- contoh ID berikutnya
