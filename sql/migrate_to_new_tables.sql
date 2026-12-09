-- =============================================================================
-- Mentoo: salin SEMUA tabel ke tabel BARU (lengkap dengan relasi + id unik),
-- tabel lama diganti nama menjadi legacy_*.   Jalankan MANUAL, SEKALI, seluruh file.
-- =============================================================================
-- Tabel yang dipindah (nama tabel baru = nama tabel yang dipakai aplikasi):
--   mentee_users, mentor_users, admin_users, mentor_bots,
--   chat_sessions, chat_messages, knowledge
--
-- Hasil:
--   * Tabel lama      -> legacy_mentee_users, legacy_mentor_users, ... (data utuh,
--                        tidak diubah, tidak dihapus; tidak bisa diakses aplikasi)
--   * Tabel baru      -> nama asli (mentee_users, ...), berisi salinan data,
--                        aplikasi hanya membaca/menulis di sini.
--
-- ID BARU YANG UNIK (text berisi uuid):
--   mentee_users.id / mentor_users.id  = id akun login (auth.users) bila ada:
--        1) id lama sama dengan id akun, atau
--        2) email sama dengan email akun, atau
--        3) id lama sudah berbentuk uuid, atau
--        4) uuid baru.
--      Karena itu mentor/mentee yang emailnya sudah punya akun otomatis
--      tersambung ke akunnya (login portal langsung menemukan datanya).
--   mentor_bots / chat_sessions / chat_messages / knowledge:
--      id lama dipertahankan bila sudah berbentuk uuid, selain itu dibuatkan
--      uuid baru. Semua kolom relasi (mentor_user_id, mentee_id, mentor_bot_id,
--      session_id, mentee_users.my_mentors) otomatis diganti ke id baru.
--   Id berikutnya otomatis uuid unik (gen_random_uuid()).
--
-- RELASI (foreign key, aktif dan tervalidasi):
--   mentor_bots.mentor_user_id   -> mentor_users.id
--   chat_sessions.mentee_id      -> mentee_users.id
--   chat_sessions.mentor_bot_id  -> mentor_bots.id
--   chat_messages.session_id     -> chat_sessions.id
--   knowledge.mentor_bot_id      -> mentor_bots.id
--
-- Baris yatim (induknya tidak ada di tabel lama) tidak bisa memenuhi relasi,
-- jadi tidak disalin; jumlahnya ditampilkan lewat NOTICE dan tetap aman di
-- tabel legacy_*.
--
-- Semua dalam satu transaksi: jika ada error, tidak ada yang berubah.
-- BACKUP DULU sebelum menjalankan. File ini TIDAK bisa dijalankan dua kali.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 0) Pemeriksaan awal + fungsi bantu (sementara, hilang saat sesi selesai)
-- -----------------------------------------------------------------------------
DO $$
DECLARE t text;
BEGIN
  IF to_regclass('public.legacy_mentee_users') IS NOT NULL THEN
    RAISE EXCEPTION 'Migrasi sudah pernah dijalankan (legacy_mentee_users sudah ada).';
  END IF;
  FOREACH t IN ARRAY ARRAY['mentee_users','mentor_users','admin_users','mentor_bots',
                           'chat_sessions','chat_messages','knowledge']
  LOOP
    IF to_regclass(format('public.%I', t)) IS NULL THEN
      RAISE EXCEPTION 'Tabel public.% tidak ditemukan.', t;
    END IF;
  END LOOP;
END
$$;

-- id baru: pertahankan bila sudah berbentuk uuid, selain itu buat uuid baru
CREATE OR REPLACE FUNCTION pg_temp.mentoo_new_id(p_old text)
RETURNS text
LANGUAGE sql
AS $$
  SELECT CASE
    WHEN p_old ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      THEN lower(p_old)
    ELSE gen_random_uuid()::text
  END;
$$;

-- peta id mentee/mentor -> id akun login bila ada
CREATE OR REPLACE FUNCTION pg_temp.mentoo_person_map(p_legacy text, p_map text)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  r record;
  c text;
  picked text;
  taken boolean;
BEGIN
  FOR r IN EXECUTE format(
    'SELECT id::text AS oid, lower(btrim(coalesce(email, ''''))) AS em
       FROM public.%I ORDER BY created_date, id::text', p_legacy)
  LOOP
    picked := NULL;
    FOR c IN
      SELECT v.x FROM (VALUES
        (1, (SELECT u.id::text FROM auth.users u WHERE u.id::text = r.oid)),
        (2, (SELECT u.id::text FROM auth.users u
             WHERE r.em <> '' AND lower(u.email) = r.em ORDER BY u.created_at LIMIT 1)),
        (3, CASE WHEN r.oid ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                 THEN lower(r.oid) END)
      ) AS v(n, x)
      WHERE v.x IS NOT NULL
      ORDER BY v.n
    LOOP
      EXECUTE format('SELECT EXISTS (SELECT 1 FROM %I WHERE new_id = $1)', p_map)
        INTO taken USING c;
      IF NOT taken THEN
        picked := c;
        EXIT;
      END IF;
    END LOOP;

    IF picked IS NULL THEN
      picked := gen_random_uuid()::text;
    END IF;
    EXECUTE format('INSERT INTO %I (old_id, new_id) VALUES ($1, $2)', p_map)
      USING r.oid, picked;
  END LOOP;
END;
$$;

-- salin baris legacy_<tabel> ke <tabel>; kolom yang ada di kedua tabel ikut
-- tersalin (termasuk kolom tambahan Anda); p_repl = ekspresi pengganti per kolom
CREATE OR REPLACE FUNCTION pg_temp.mentoo_copy(p_tbl text, p_joins text, p_repl jsonb)
RETURNS bigint
LANGUAGE plpgsql
AS $$
DECLARE
  v_cols text;
  v_sel text;
  n bigint;
BEGIN
  SELECT string_agg(quote_ident(a.attname), ', ' ORDER BY a.attnum),
         string_agg(
           CASE WHEN p_repl ->> a.attname IS NOT NULL THEN p_repl ->> a.attname
                ELSE format('l.%I::%s', a.attname, format_type(a.atttypid, a.atttypmod)) END,
           ', ' ORDER BY a.attnum)
    INTO v_cols, v_sel
  FROM pg_attribute a
  WHERE a.attrelid = format('public.%I', p_tbl)::regclass
    AND a.attnum > 0
    AND NOT a.attisdropped
    AND a.attgenerated = ''
    AND EXISTS (
      SELECT 1 FROM pg_attribute b
      WHERE b.attrelid = format('public.%I', 'legacy_' || p_tbl)::regclass
        AND b.attname = a.attname AND b.attnum > 0 AND NOT b.attisdropped
    );

  EXECUTE format('INSERT INTO public.%I (%s) SELECT %s FROM public.%I l %s',
                 p_tbl, v_cols, v_sel, 'legacy_' || p_tbl, p_joins);
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1) Tabel lama -> legacy_* (trigger & policy dilepas, nama index/constraint
--    diberi awalan legacy_, akses aplikasi ditutup)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  t text;
  r record;
BEGIN
  FOREACH t IN ARRAY ARRAY['mentee_users','mentor_users','admin_users','mentor_bots',
                           'chat_sessions','chat_messages','knowledge']
  LOOP
    -- trigger lama akan menyentuh tabel BARU (dipanggil lewat nama), jadi dilepas
    FOR r IN
      SELECT tgname FROM pg_trigger
      WHERE tgrelid = format('public.%I', t)::regclass AND NOT tgisinternal
    LOOP
      EXECUTE format('DROP TRIGGER %I ON public.%I', r.tgname, t);
    END LOOP;

    FOR r IN
      SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = t
    LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', r.policyname, t);
    END LOOP;

    FOR r IN
      SELECT conname FROM pg_constraint
      WHERE conrelid = format('public.%I', t)::regclass AND contype IN ('p','u','f','c','x')
    LOOP
      EXECUTE format('ALTER TABLE public.%I RENAME CONSTRAINT %I TO %I',
                     t, r.conname, left('legacy_' || r.conname, 63));
    END LOOP;

    FOR r IN
      SELECT indexname FROM pg_indexes
      WHERE schemaname = 'public' AND tablename = t AND indexname NOT LIKE 'legacy\_%'
    LOOP
      EXECUTE format('ALTER INDEX public.%I RENAME TO %I',
                     r.indexname, left('legacy_' || r.indexname, 63));
    END LOOP;

    EXECUTE format('ALTER TABLE public.%I RENAME TO %I', t, 'legacy_' || t);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', 'legacy_' || t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', 'legacy_' || t);
  END LOOP;
END
$$;

-- -----------------------------------------------------------------------------
-- 2) Tabel baru: struktur sama dengan tabel lama (kolom, default, CHECK),
--    kolom uuid -> text, id otomatis uuid unik
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  t text;
  r record;
BEGIN
  FOREACH t IN ARRAY ARRAY['mentee_users','mentor_users','admin_users','mentor_bots',
                           'chat_sessions','chat_messages','knowledge']
  LOOP
    EXECUTE format(
      'CREATE TABLE public.%I (LIKE public.%I INCLUDING DEFAULTS INCLUDING CONSTRAINTS INCLUDING GENERATED INCLUDING COMMENTS)',
      t, 'legacy_' || t);

    FOR r IN
      SELECT column_name, data_type, udt_name
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = t
        AND (data_type = 'uuid' OR (data_type = 'ARRAY' AND udt_name = '_uuid'))
    LOOP
      EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I DROP DEFAULT', t, r.column_name);
      IF r.data_type = 'uuid' THEN
        EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I TYPE text USING %I::text',
                       t, r.column_name, r.column_name);
      ELSE
        EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I TYPE text[] USING %I::text[]',
                       t, r.column_name, r.column_name);
        EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I SET DEFAULT ''{}''',
                       t, r.column_name);
      END IF;
    END LOOP;
  END LOOP;

  -- id unik otomatis untuk tabel yang id-nya dibuat database
  FOREACH t IN ARRAY ARRAY['mentor_bots','chat_sessions','chat_messages','knowledge']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN id SET DEFAULT gen_random_uuid()::text', t);
  END LOOP;
  -- mentee_users / mentor_users / admin_users: id = id akun login, tanpa default
  FOREACH t IN ARRAY ARRAY['mentee_users','mentor_users','admin_users']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN id DROP DEFAULT', t);
  END LOOP;
END
$$;

-- -----------------------------------------------------------------------------
-- 3) Peta id lama -> id baru
-- -----------------------------------------------------------------------------
CREATE TEMP TABLE _map_mentee  (old_id text PRIMARY KEY, new_id text NOT NULL UNIQUE) ON COMMIT DROP;
CREATE TEMP TABLE _map_mentor  (old_id text PRIMARY KEY, new_id text NOT NULL UNIQUE) ON COMMIT DROP;
CREATE TEMP TABLE _map_bot     (old_id text PRIMARY KEY, new_id text NOT NULL UNIQUE) ON COMMIT DROP;
CREATE TEMP TABLE _map_session (old_id text PRIMARY KEY, new_id text NOT NULL UNIQUE) ON COMMIT DROP;

SELECT pg_temp.mentoo_person_map('legacy_mentee_users', '_map_mentee');
SELECT pg_temp.mentoo_person_map('legacy_mentor_users', '_map_mentor');

INSERT INTO _map_bot (old_id, new_id)
SELECT b.id::text, pg_temp.mentoo_new_id(b.id::text)
FROM public.legacy_mentor_bots b
WHERE b.mentor_user_id::text IN (SELECT old_id FROM _map_mentor);

INSERT INTO _map_session (old_id, new_id)
SELECT s.id::text, pg_temp.mentoo_new_id(s.id::text)
FROM public.legacy_chat_sessions s
WHERE s.mentee_id::text IN (SELECT old_id FROM _map_mentee)
  AND s.mentor_bot_id::text IN (SELECT old_id FROM _map_bot);

-- -----------------------------------------------------------------------------
-- 4) Salin data (relasi diganti ke id baru)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  n bigint;
  total bigint;
  t text;
BEGIN
  n := pg_temp.mentoo_copy(
    'mentee_users',
    'JOIN _map_mentee mm ON mm.old_id = l.id::text',
    jsonb_build_object(
      'id', 'mm.new_id',
      'my_mentors',
      'coalesce((SELECT array_agg(DISTINCT mb.new_id) FROM unnest(l.my_mentors::text[]) AS u(x) JOIN _map_bot mb ON mb.old_id = u.x), ''{}''::text[])'
    ));
  SELECT count(*) INTO total FROM public.legacy_mentee_users;
  RAISE NOTICE 'mentee_users   : % dari % baris disalin', n, total;

  n := pg_temp.mentoo_copy(
    'mentor_users',
    'JOIN _map_mentor mm ON mm.old_id = l.id::text',
    jsonb_build_object('id', 'mm.new_id'));
  SELECT count(*) INTO total FROM public.legacy_mentor_users;
  RAISE NOTICE 'mentor_users   : % dari % baris disalin', n, total;

  n := pg_temp.mentoo_copy('admin_users', '', '{}'::jsonb);
  SELECT count(*) INTO total FROM public.legacy_admin_users;
  RAISE NOTICE 'admin_users    : % dari % baris disalin', n, total;

  n := pg_temp.mentoo_copy(
    'mentor_bots',
    'JOIN _map_bot mb ON mb.old_id = l.id::text JOIN _map_mentor mm ON mm.old_id = l.mentor_user_id::text',
    jsonb_build_object('id', 'mb.new_id', 'mentor_user_id', 'mm.new_id'));
  SELECT count(*) INTO total FROM public.legacy_mentor_bots;
  RAISE NOTICE 'mentor_bots    : % dari % baris disalin', n, total;

  n := pg_temp.mentoo_copy(
    'chat_sessions',
    'JOIN _map_session ms ON ms.old_id = l.id::text JOIN _map_mentee me ON me.old_id = l.mentee_id::text JOIN _map_bot mb ON mb.old_id = l.mentor_bot_id::text',
    jsonb_build_object('id', 'ms.new_id', 'mentee_id', 'me.new_id', 'mentor_bot_id', 'mb.new_id'));
  SELECT count(*) INTO total FROM public.legacy_chat_sessions;
  RAISE NOTICE 'chat_sessions  : % dari % baris disalin', n, total;

  n := pg_temp.mentoo_copy(
    'chat_messages',
    'JOIN _map_session ms ON ms.old_id = l.session_id::text',
    jsonb_build_object('id', 'pg_temp.mentoo_new_id(l.id::text)', 'session_id', 'ms.new_id'));
  SELECT count(*) INTO total FROM public.legacy_chat_messages;
  RAISE NOTICE 'chat_messages  : % dari % baris disalin', n, total;

  n := pg_temp.mentoo_copy(
    'knowledge',
    'JOIN _map_bot mb ON mb.old_id = l.mentor_bot_id::text',
    jsonb_build_object('id', 'pg_temp.mentoo_new_id(l.id::text)', 'mentor_bot_id', 'mb.new_id'));
  SELECT count(*) INTO total FROM public.legacy_knowledge;
  RAISE NOTICE 'knowledge      : % dari % baris disalin', n, total;

  -- id pesan/knowledge harus unik; mentoo_new_id mempertahankan uuid lama, jadi aman
  FOREACH t IN ARRAY ARRAY['mentee_users','mentor_users','admin_users','mentor_bots',
                           'chat_sessions','chat_messages','knowledge']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ADD PRIMARY KEY (id)', t);
  END LOOP;
END
$$;

-- -----------------------------------------------------------------------------
-- 5) Relasi (foreign key) + unique + index
-- -----------------------------------------------------------------------------
ALTER TABLE public.mentor_bots
  ADD CONSTRAINT mentor_bots_mentor_user_id_fkey
  FOREIGN KEY (mentor_user_id) REFERENCES public.mentor_users(id)
  ON UPDATE CASCADE ON DELETE CASCADE;

ALTER TABLE public.chat_sessions
  ADD CONSTRAINT chat_sessions_mentee_id_fkey
  FOREIGN KEY (mentee_id) REFERENCES public.mentee_users(id)
  ON UPDATE CASCADE ON DELETE CASCADE;

ALTER TABLE public.chat_sessions
  ADD CONSTRAINT chat_sessions_mentor_bot_id_fkey
  FOREIGN KEY (mentor_bot_id) REFERENCES public.mentor_bots(id)
  ON UPDATE CASCADE ON DELETE CASCADE;

ALTER TABLE public.chat_messages
  ADD CONSTRAINT chat_messages_session_id_fkey
  FOREIGN KEY (session_id) REFERENCES public.chat_sessions(id)
  ON UPDATE CASCADE ON DELETE CASCADE;

ALTER TABLE public.knowledge
  ADD CONSTRAINT knowledge_mentor_bot_id_fkey
  FOREIGN KEY (mentor_bot_id) REFERENCES public.mentor_bots(id)
  ON UPDATE CASCADE ON DELETE CASCADE;

-- satu Mentor AI per mentor (dilewati bila data lama punya lebih dari satu)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.mentor_bots GROUP BY mentor_user_id HAVING count(*) > 1
  ) THEN
    RAISE NOTICE 'Ada mentor dengan lebih dari satu Mentor AI: UNIQUE(mentor_user_id) tidak dipasang.';
  ELSE
    ALTER TABLE public.mentor_bots
      ADD CONSTRAINT mentor_bots_mentor_user_id_key UNIQUE (mentor_user_id);
  END IF;
END
$$;

CREATE INDEX mentee_users_email_idx        ON public.mentee_users (email);
CREATE INDEX mentee_users_my_mentors_gin   ON public.mentee_users USING gin (my_mentors);
CREATE INDEX mentor_users_email_idx        ON public.mentor_users (email);
CREATE INDEX mentor_users_status_idx       ON public.mentor_users (status);
CREATE INDEX mentor_bots_active_verified_idx
  ON public.mentor_bots (is_active, verified) WHERE is_active AND verified;
CREATE INDEX chat_sessions_mentee_id_idx   ON public.chat_sessions (mentee_id, updated_date DESC);
CREATE INDEX chat_sessions_mentor_bot_id_idx ON public.chat_sessions (mentor_bot_id, updated_date DESC);
CREATE INDEX chat_messages_session_id_idx  ON public.chat_messages (session_id, created_date);
CREATE INDEX knowledge_mentor_bot_id_idx   ON public.knowledge (mentor_bot_id, created_date);
CREATE INDEX knowledge_enabled_idx         ON public.knowledge (mentor_bot_id) WHERE is_enabled;

-- -----------------------------------------------------------------------------
-- 6) Trigger (dibuat SETELAH data tersalin supaya nilai lama tidak berubah)
-- -----------------------------------------------------------------------------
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

CREATE TRIGGER mentee_users_set_updated_date
  BEFORE UPDATE ON public.mentee_users FOR EACH ROW EXECUTE FUNCTION public.set_updated_date();
CREATE TRIGGER mentor_users_set_updated_date
  BEFORE UPDATE ON public.mentor_users FOR EACH ROW EXECUTE FUNCTION public.set_updated_date();
CREATE TRIGGER mentor_bots_set_updated_date
  BEFORE UPDATE ON public.mentor_bots FOR EACH ROW EXECUTE FUNCTION public.set_updated_date();
CREATE TRIGGER chat_sessions_set_updated_date
  BEFORE UPDATE ON public.chat_sessions FOR EACH ROW EXECUTE FUNCTION public.set_updated_date();
CREATE TRIGGER chat_messages_set_updated_date
  BEFORE UPDATE ON public.chat_messages FOR EACH ROW EXECUTE FUNCTION public.set_updated_date();
CREATE TRIGGER knowledge_set_updated_date
  BEFORE UPDATE ON public.knowledge FOR EACH ROW EXECUTE FUNCTION public.set_updated_date();

CREATE OR REPLACE FUNCTION public.sync_chat_session_from_messages()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  sid text;
  cnt integer;
  last_text text;
  first_user text;
BEGIN
  sid := COALESCE(NEW.session_id, OLD.session_id);

  SELECT count(*)::integer INTO cnt
  FROM public.chat_messages WHERE session_id = sid;

  SELECT left(m.content, 2000) INTO last_text
  FROM public.chat_messages m
  WHERE m.session_id = sid
  ORDER BY m.created_date DESC LIMIT 1;

  SELECT left(m.content, 200) INTO first_user
  FROM public.chat_messages m
  WHERE m.session_id = sid AND m.role = 'user'
  ORDER BY m.created_date ASC LIMIT 1;

  UPDATE public.chat_sessions
  SET message_count = cnt,
      last_message = last_text,
      title = CASE
        WHEN title IS NULL OR btrim(title) = '' THEN coalesce(first_user, title)
        ELSE title
      END,
      updated_date = now()
  WHERE id = sid;

  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE TRIGGER chat_messages_sync_session
  AFTER INSERT OR UPDATE OR DELETE ON public.chat_messages
  FOR EACH ROW EXECUTE FUNCTION public.sync_chat_session_from_messages();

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

-- -----------------------------------------------------------------------------
-- 7) Hak akses (grant) + RLS
-- -----------------------------------------------------------------------------
GRANT SELECT, INSERT, UPDATE ON public.mentee_users TO authenticated;

GRANT SELECT, DELETE ON public.mentor_users TO authenticated;
GRANT INSERT (id, email, full_name, phone, specialist, cv_url) ON public.mentor_users TO authenticated;
GRANT UPDATE (email, full_name, phone, specialist, cv_url) ON public.mentor_users TO authenticated;

GRANT SELECT, DELETE ON public.mentor_bots TO authenticated;
GRANT INSERT (id, mentor_user_id, name, photo_url, institution, specialist,
              prompt, personality, is_active) ON public.mentor_bots TO authenticated;
GRANT UPDATE (name, photo_url, institution, specialist, prompt, personality, is_active)
  ON public.mentor_bots TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_messages TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.knowledge TO authenticated;
GRANT SELECT ON public.admin_users TO authenticated;

GRANT ALL ON public.mentee_users, public.mentor_users, public.admin_users, public.mentor_bots,
             public.chat_sessions, public.chat_messages, public.knowledge TO service_role;

ALTER TABLE public.mentee_users  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mentor_users  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_users   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mentor_bots   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge     ENABLE ROW LEVEL SECURITY;

-- mentee_users
CREATE POLICY "Mentees can read their own row"
  ON public.mentee_users FOR SELECT TO authenticated
  USING ((SELECT auth.uid())::text = id);
CREATE POLICY "Mentees can create their own row"
  ON public.mentee_users FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid())::text = id);
CREATE POLICY "Mentees can update their own row"
  ON public.mentee_users FOR UPDATE TO authenticated
  USING ((SELECT auth.uid())::text = id)
  WITH CHECK ((SELECT auth.uid())::text = id);
CREATE POLICY "Admins can read all mentee users"
  ON public.mentee_users FOR SELECT TO authenticated
  USING (public.is_mentoo_admin());
CREATE POLICY "Mentors can read mentees who chat with their bot"
  ON public.mentee_users FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.chat_sessions s
      JOIN public.mentor_bots b ON b.id = s.mentor_bot_id
      WHERE s.mentee_id = mentee_users.id
        AND b.mentor_user_id = (SELECT auth.uid())::text
    )
  );

-- mentor_users
CREATE POLICY "Mentors can read their own row"
  ON public.mentor_users FOR SELECT TO authenticated
  USING ((SELECT auth.uid())::text = id);
CREATE POLICY "Mentors can create their own row"
  ON public.mentor_users FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid())::text = id);
CREATE POLICY "Mentors can update their own row"
  ON public.mentor_users FOR UPDATE TO authenticated
  USING ((SELECT auth.uid())::text = id)
  WITH CHECK ((SELECT auth.uid())::text = id);
CREATE POLICY "Mentors can delete their own row"
  ON public.mentor_users FOR DELETE TO authenticated
  USING ((SELECT auth.uid())::text = id);
CREATE POLICY "Admins can read all mentor users"
  ON public.mentor_users FOR SELECT TO authenticated
  USING (public.is_mentoo_admin());

-- mentor_bots
CREATE POLICY "Mentors can read their own bot"
  ON public.mentor_bots FOR SELECT TO authenticated
  USING ((SELECT auth.uid())::text = mentor_user_id);
CREATE POLICY "Mentees can read active verified bots"
  ON public.mentor_bots FOR SELECT TO authenticated
  USING (is_active = true AND verified = true);
CREATE POLICY "Mentors can create their own bot"
  ON public.mentor_bots FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid())::text = mentor_user_id);
CREATE POLICY "Mentors can update their own bot"
  ON public.mentor_bots FOR UPDATE TO authenticated
  USING ((SELECT auth.uid())::text = mentor_user_id)
  WITH CHECK ((SELECT auth.uid())::text = mentor_user_id);
CREATE POLICY "Mentors can delete their own bot"
  ON public.mentor_bots FOR DELETE TO authenticated
  USING ((SELECT auth.uid())::text = mentor_user_id);
CREATE POLICY "Admins can read all mentor bots"
  ON public.mentor_bots FOR SELECT TO authenticated
  USING (public.is_mentoo_admin());

-- chat_sessions
CREATE POLICY "Mentees can read their own sessions"
  ON public.chat_sessions FOR SELECT TO authenticated
  USING ((SELECT auth.uid())::text = mentee_id);
CREATE POLICY "Mentors can read sessions of their bot"
  ON public.chat_sessions FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.mentor_bots b
      WHERE b.id = mentor_bot_id AND b.mentor_user_id = (SELECT auth.uid())::text
    )
  );
CREATE POLICY "Mentees can create their own sessions"
  ON public.chat_sessions FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid())::text = mentee_id);
CREATE POLICY "Mentees can update their own sessions"
  ON public.chat_sessions FOR UPDATE TO authenticated
  USING ((SELECT auth.uid())::text = mentee_id)
  WITH CHECK ((SELECT auth.uid())::text = mentee_id);
CREATE POLICY "Mentees can delete their own sessions"
  ON public.chat_sessions FOR DELETE TO authenticated
  USING ((SELECT auth.uid())::text = mentee_id);
CREATE POLICY "Admins can read all chat sessions"
  ON public.chat_sessions FOR SELECT TO authenticated
  USING (public.is_mentoo_admin());

-- chat_messages
CREATE POLICY "Mentees can read messages in their sessions"
  ON public.chat_messages FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.chat_sessions s
      WHERE s.id = session_id AND s.mentee_id = (SELECT auth.uid())::text
    )
  );
CREATE POLICY "Mentors can read messages of their bot sessions"
  ON public.chat_messages FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.chat_sessions s
      JOIN public.mentor_bots b ON b.id = s.mentor_bot_id
      WHERE s.id = session_id AND b.mentor_user_id = (SELECT auth.uid())::text
    )
  );
CREATE POLICY "Mentees can insert messages in their sessions"
  ON public.chat_messages FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.chat_sessions s
      WHERE s.id = session_id AND s.mentee_id = (SELECT auth.uid())::text
    )
  );
CREATE POLICY "Mentees can update messages in their sessions"
  ON public.chat_messages FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.chat_sessions s
      WHERE s.id = session_id AND s.mentee_id = (SELECT auth.uid())::text
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.chat_sessions s
      WHERE s.id = session_id AND s.mentee_id = (SELECT auth.uid())::text
    )
  );
CREATE POLICY "Mentees can delete messages in their sessions"
  ON public.chat_messages FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.chat_sessions s
      WHERE s.id = session_id AND s.mentee_id = (SELECT auth.uid())::text
    )
  );
CREATE POLICY "Admins can read all chat messages"
  ON public.chat_messages FOR SELECT TO authenticated
  USING (public.is_mentoo_admin());

-- knowledge
CREATE POLICY "Mentors can read their bot knowledge"
  ON public.knowledge FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.mentor_bots b
      WHERE b.id = mentor_bot_id AND b.mentor_user_id = (SELECT auth.uid())::text
    )
  );
CREATE POLICY "Mentors can add their bot knowledge"
  ON public.knowledge FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.mentor_bots b
      WHERE b.id = mentor_bot_id AND b.mentor_user_id = (SELECT auth.uid())::text
    )
  );
CREATE POLICY "Mentors can update their bot knowledge"
  ON public.knowledge FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.mentor_bots b
      WHERE b.id = mentor_bot_id AND b.mentor_user_id = (SELECT auth.uid())::text
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.mentor_bots b
      WHERE b.id = mentor_bot_id AND b.mentor_user_id = (SELECT auth.uid())::text
    )
  );
CREATE POLICY "Mentors can delete their bot knowledge"
  ON public.knowledge FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.mentor_bots b
      WHERE b.id = mentor_bot_id AND b.mentor_user_id = (SELECT auth.uid())::text
    )
  );

-- admin_users
CREATE POLICY "Admins can read admin_users"
  ON public.admin_users FOR SELECT TO authenticated
  USING ((SELECT auth.uid())::text = id);

NOTIFY pgrst, 'reload schema';

COMMIT;

-- -----------------------------------------------------------------------------
-- Cek hasil (jalankan setelah COMMIT)
-- -----------------------------------------------------------------------------
-- Jumlah baris lama vs baru:
--   SELECT 'mentee_users' t, (SELECT count(*) FROM public.legacy_mentee_users) lama, (SELECT count(*) FROM public.mentee_users) baru
--   UNION ALL SELECT 'mentor_users', (SELECT count(*) FROM public.legacy_mentor_users), (SELECT count(*) FROM public.mentor_users)
--   UNION ALL SELECT 'admin_users', (SELECT count(*) FROM public.legacy_admin_users), (SELECT count(*) FROM public.admin_users)
--   UNION ALL SELECT 'mentor_bots', (SELECT count(*) FROM public.legacy_mentor_bots), (SELECT count(*) FROM public.mentor_bots)
--   UNION ALL SELECT 'chat_sessions', (SELECT count(*) FROM public.legacy_chat_sessions), (SELECT count(*) FROM public.chat_sessions)
--   UNION ALL SELECT 'chat_messages', (SELECT count(*) FROM public.legacy_chat_messages), (SELECT count(*) FROM public.chat_messages)
--   UNION ALL SELECT 'knowledge', (SELECT count(*) FROM public.legacy_knowledge), (SELECT count(*) FROM public.knowledge);
--
-- Mentor yang sudah tersambung ke akun login (harus true untuk yang punya akun):
--   SELECT m.email, (u.id IS NOT NULL) AS punya_akun
--   FROM public.mentor_users m LEFT JOIN auth.users u ON u.id::text = m.id;
--
-- Setelah ini jalankan sql/mentor_login_accounts.sql bila ada mentor tanpa akun.
