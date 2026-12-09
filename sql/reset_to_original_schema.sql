-- =============================================================================
-- Mentoo: HAPUS SEMUA DATA + kembalikan tipe data kolom ke AWAL (uuid)
-- Jalankan MANUAL di Supabase SQL Editor, SEKALI, seluruh file. BACKUP DULU.
-- =============================================================================
-- Yang dilakukan (dalam satu transaksi, gagal = tidak ada yang berubah):
--   1. Hapus semua tabel Mentoo BESERTA datanya, termasuk tabel legacy_*
--      (legacy_mentee_users, legacy_mentor_users, legacy_admin_users,
--       legacy_mentor_bots, legacy_chat_sessions, legacy_chat_messages,
--       legacy_knowledge) dan mentor_knowledge bila masih ada.
--   2. Buat ulang semua tabel dengan tipe data AWAL (sebelum uuid_to_text.sql):
--      semua kolom id / relasi = uuid, mentee_users.my_mentors = uuid[].
--   3. Buat ulang relasi (foreign key), unique, index, trigger, fungsi,
--      hak akses (grant), dan policy RLS versi uuid.
--
-- Yang TIDAK disentuh:
--   * auth.users (akun login tetap ada; email/password lama tetap bisa dipakai)
--   * Storage bucket mentor-cv / mentor-knowledge (file di dalamnya tetap ada,
--     hanya baris database-nya yang terhapus).
--
-- Setelah ini JANGAN jalankan lagi: uuid_to_text.sql, relations_and_id_format.sql,
-- migrate_to_new_tables.sql (akan mengubah tipe lagi / sudah tidak perlu).
-- Semua tabel kosong, jadi mentee/mentor mengisi ulang lewat aplikasi:
--   * mentee_users dibuat ulang otomatis oleh trigger saat orang daftar/masuk.
--   * mentor mengisi formulir pengajuan lagi.
--   * admin_users kosong -> pemanggil pertama bootstrap_mentoo_admin() jadi admin.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1) Lepas trigger auth (harus sebelum fungsi handle_new_user di-drop)
-- -----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

-- -----------------------------------------------------------------------------
-- 2) Hapus semua tabel Mentoo (CASCADE ikut menghapus trigger & policy tabel)
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS public.chat_messages CASCADE;
DROP TABLE IF EXISTS public.chat_sessions CASCADE;
DROP TABLE IF EXISTS public.knowledge CASCADE;
DROP TABLE IF EXISTS public.mentor_knowledge CASCADE;
DROP TABLE IF EXISTS public.mentor_bots CASCADE;
DROP TABLE IF EXISTS public.mentor_users CASCADE;
DROP TABLE IF EXISTS public.mentee_users CASCADE;
DROP TABLE IF EXISTS public.admin_users CASCADE;
DROP TABLE IF EXISTS public.legacy_mentee_users CASCADE;
DROP TABLE IF EXISTS public.legacy_mentor_users CASCADE;
DROP TABLE IF EXISTS public.legacy_admin_users CASCADE;
DROP TABLE IF EXISTS public.legacy_mentor_bots CASCADE;
DROP TABLE IF EXISTS public.legacy_chat_sessions CASCADE;
DROP TABLE IF EXISTS public.legacy_chat_messages CASCADE;
DROP TABLE IF EXISTS public.legacy_knowledge CASCADE;

-- -----------------------------------------------------------------------------
-- 3) Hapus fungsi lama (versi uuid MAUPUN versi text)
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.handle_new_user();
DROP FUNCTION IF EXISTS public.admin_set_mentor_active(uuid, boolean);
DROP FUNCTION IF EXISTS public.admin_set_mentor_active(text, boolean);
DROP FUNCTION IF EXISTS public.admin_set_mentor_verified(uuid, boolean);
DROP FUNCTION IF EXISTS public.admin_set_mentor_verified(text, boolean);
DROP FUNCTION IF EXISTS public.is_mentoo_admin();
DROP FUNCTION IF EXISTS public.bootstrap_mentoo_admin();
DROP FUNCTION IF EXISTS public.sync_chat_session_from_messages();
DROP FUNCTION IF EXISTS public.set_updated_date();
DROP FUNCTION IF EXISTS public.enforce_knowledge_limit();
DROP FUNCTION IF EXISTS public.enforce_mentor_knowledge_limit();
DROP FUNCTION IF EXISTS public.mentoo_next_id(text, text);
DROP FUNCTION IF EXISTS public.mentoo_next_id(text);

-- -----------------------------------------------------------------------------
-- 4) Fungsi bantu + tabel (tipe data AWAL, semua id/relasi = uuid)
-- -----------------------------------------------------------------------------
CREATE FUNCTION public.set_updated_date()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_date = now();
  RETURN NEW;
END;
$$;

CREATE TABLE public.admin_users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_date timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.admin_users TO authenticated;
GRANT ALL ON public.admin_users TO service_role;

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

-- mentee_users (MenteeUser)
CREATE TABLE public.mentee_users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL DEFAULT '' CHECK (char_length(email) <= 255),
  full_name text NOT NULL DEFAULT '' CHECK (char_length(full_name) <= 100),
  nickname text CHECK (nickname IS NULL OR char_length(nickname) <= 50),
  interest_field text[] NOT NULL DEFAULT '{}',
  my_mentors uuid[] NOT NULL DEFAULT '{}',
  explanation_style text CHECK (
    explanation_style IS NULL OR char_length(explanation_style) <= 100
  ),
  created_date timestamptz NOT NULL DEFAULT now(),
  updated_date timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX mentee_users_email_idx ON public.mentee_users (email);
CREATE INDEX mentee_users_my_mentors_gin ON public.mentee_users USING gin (my_mentors);

CREATE TRIGGER mentee_users_set_updated_date
  BEFORE UPDATE ON public.mentee_users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_date();

GRANT SELECT, INSERT, UPDATE ON public.mentee_users TO authenticated;
GRANT ALL ON public.mentee_users TO service_role;

ALTER TABLE public.mentee_users ENABLE ROW LEVEL SECURITY;

-- mentor_users (MentorUser)
CREATE TABLE public.mentor_users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL CHECK (char_length(email) BETWEEN 3 AND 255),
  full_name text NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 1 AND 100),
  phone text NOT NULL CHECK (phone ~ '^\+?[0-9]{8,15}$'),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'active', 'inactive', 'rejected')),
  specialist text[] NOT NULL DEFAULT '{}',
  cv_url text CHECK (cv_url IS NULL OR char_length(cv_url) <= 2000),
  created_date timestamptz NOT NULL DEFAULT now(),
  updated_date timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX mentor_users_email_idx ON public.mentor_users (email);
CREATE INDEX mentor_users_status_idx ON public.mentor_users (status);

CREATE TRIGGER mentor_users_set_updated_date
  BEFORE UPDATE ON public.mentor_users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_date();

-- status hanya diubah service_role/admin (bukan grant ke authenticated)
GRANT SELECT, DELETE ON public.mentor_users TO authenticated;
GRANT INSERT (id, email, full_name, phone, specialist, cv_url) ON public.mentor_users TO authenticated;
GRANT UPDATE (email, full_name, phone, specialist, cv_url) ON public.mentor_users TO authenticated;
GRANT ALL ON public.mentor_users TO service_role;

ALTER TABLE public.mentor_users ENABLE ROW LEVEL SECURITY;

-- mentor_bots (MentorBot, 1 bot per mentor)
CREATE TABLE public.mentor_bots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mentor_user_id uuid NOT NULL UNIQUE REFERENCES public.mentor_users(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT '' CHECK (char_length(name) <= 150),
  photo_url text CHECK (photo_url IS NULL OR char_length(photo_url) <= 2000),
  institution text CHECK (institution IS NULL OR char_length(institution) <= 150),
  specialist text[] NOT NULL DEFAULT '{}',
  prompt text NOT NULL DEFAULT '',
  personality text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT false,
  verified boolean NOT NULL DEFAULT false,
  total_mentees integer NOT NULL DEFAULT 0 CHECK (total_mentees >= 0),
  total_chats integer NOT NULL DEFAULT 0 CHECK (total_chats >= 0),
  rating numeric(3, 2) NOT NULL DEFAULT 0 CHECK (rating >= 0 AND rating <= 5),
  rating_count integer NOT NULL DEFAULT 0 CHECK (rating_count >= 0),
  created_date timestamptz NOT NULL DEFAULT now(),
  updated_date timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX mentor_bots_active_verified_idx
  ON public.mentor_bots (is_active, verified)
  WHERE is_active AND verified;

CREATE TRIGGER mentor_bots_set_updated_date
  BEFORE UPDATE ON public.mentor_bots
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_date();

-- verified/statistik hanya diubah service_role (admin); mentor isi profil & prompt
GRANT SELECT, DELETE ON public.mentor_bots TO authenticated;
GRANT INSERT (
  id, mentor_user_id, name, photo_url, institution, specialist,
  prompt, personality, is_active
) ON public.mentor_bots TO authenticated;
GRANT UPDATE (
  name, photo_url, institution, specialist, prompt, personality, is_active
) ON public.mentor_bots TO authenticated;
GRANT ALL ON public.mentor_bots TO service_role;

ALTER TABLE public.mentor_bots ENABLE ROW LEVEL SECURITY;

-- chat_sessions (ChatSession)
CREATE TABLE public.chat_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mentee_id uuid NOT NULL REFERENCES public.mentee_users(id) ON DELETE CASCADE,
  mentor_bot_id uuid NOT NULL REFERENCES public.mentor_bots(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT '' CHECK (char_length(title) <= 200),
  last_message text CHECK (last_message IS NULL OR char_length(last_message) <= 2000),
  message_count integer NOT NULL DEFAULT 0 CHECK (message_count >= 0),
  created_date timestamptz NOT NULL DEFAULT now(),
  updated_date timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX chat_sessions_mentee_id_idx
  ON public.chat_sessions (mentee_id, updated_date DESC);
CREATE INDEX chat_sessions_mentor_bot_id_idx
  ON public.chat_sessions (mentor_bot_id, updated_date DESC);

CREATE TRIGGER chat_sessions_set_updated_date
  BEFORE UPDATE ON public.chat_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_date();

GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_sessions TO authenticated;
GRANT ALL ON public.chat_sessions TO service_role;

ALTER TABLE public.chat_sessions ENABLE ROW LEVEL SECURITY;

-- chat_messages (ChatMessage)
CREATE TABLE public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.chat_sessions(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL CHECK (char_length(btrim(content)) BETWEEN 1 AND 20000),
  created_date timestamptz NOT NULL DEFAULT now(),
  updated_date timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX chat_messages_session_id_idx
  ON public.chat_messages (session_id, created_date);

CREATE TRIGGER chat_messages_set_updated_date
  BEFORE UPDATE ON public.chat_messages
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_date();

GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_messages TO authenticated;
GRANT ALL ON public.chat_messages TO service_role;

ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

-- Sinkronkan message_count + last_message dari isi ChatMessage
CREATE FUNCTION public.sync_chat_session_from_messages()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  sid uuid;
  cnt integer;
  last_text text;
  first_user text;
BEGIN
  sid := COALESCE(NEW.session_id, OLD.session_id);

  SELECT count(*)::integer INTO cnt
  FROM public.chat_messages
  WHERE session_id = sid;

  SELECT left(m.content, 2000) INTO last_text
  FROM public.chat_messages m
  WHERE m.session_id = sid
  ORDER BY m.created_date DESC
  LIMIT 1;

  SELECT left(m.content, 200) INTO first_user
  FROM public.chat_messages m
  WHERE m.session_id = sid AND m.role = 'user'
  ORDER BY m.created_date ASC
  LIMIT 1;

  UPDATE public.chat_sessions
  SET
    message_count = cnt,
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

-- knowledge (Twin Vault)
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
    OR (type = 'file' AND file_url IS NOT NULL AND char_length(file_url) >= 1)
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

CREATE FUNCTION public.enforce_knowledge_limit()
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

-- -----------------------------------------------------------------------------
-- 5) Fungsi admin (versi uuid)
-- -----------------------------------------------------------------------------
CREATE FUNCTION public.is_mentoo_admin()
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

CREATE FUNCTION public.bootstrap_mentoo_admin()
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

CREATE FUNCTION public.admin_set_mentor_active(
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

CREATE FUNCTION public.admin_set_mentor_verified(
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

-- -----------------------------------------------------------------------------
-- 6) Trigger akun baru -> mentee_users (versi uuid)
-- -----------------------------------------------------------------------------
CREATE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _name text := '';
  _interests text[] := '{}';
BEGIN
  BEGIN
    _name := left(btrim(coalesce(NEW.raw_user_meta_data ->> 'name', '')), 100);
    IF jsonb_typeof(NEW.raw_user_meta_data -> 'interests') = 'array' THEN
      SELECT coalesce(array_agg(DISTINCT left(v, 100)), '{}') INTO _interests
      FROM jsonb_array_elements_text(NEW.raw_user_meta_data -> 'interests') AS t(v);
    END IF;
    IF cardinality(_interests) < 2 OR cardinality(_interests) > 60 THEN
      _interests := '{}';
    END IF;

    INSERT INTO public.mentee_users (id, full_name, email, interest_field)
    VALUES (
      NEW.id,
      _name,
      left(coalesce(NEW.email, ''), 255),
      _interests
    )
    ON CONFLICT (id) DO NOTHING;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'handle_new_user failed for %: %', NEW.id, SQLERRM;
  END;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- -----------------------------------------------------------------------------
-- 7) Policy RLS (versi uuid)
-- -----------------------------------------------------------------------------
-- mentee_users
CREATE POLICY "Mentees can read their own row"
  ON public.mentee_users FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = id);
CREATE POLICY "Mentees can create their own row"
  ON public.mentee_users FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = id);
CREATE POLICY "Mentees can update their own row"
  ON public.mentee_users FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = id)
  WITH CHECK ((SELECT auth.uid()) = id);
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
        AND b.mentor_user_id = (SELECT auth.uid())
    )
  );

-- mentor_users
CREATE POLICY "Mentors can read their own row"
  ON public.mentor_users FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = id);
CREATE POLICY "Mentors can create their own row"
  ON public.mentor_users FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = id);
CREATE POLICY "Mentors can update their own row"
  ON public.mentor_users FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = id)
  WITH CHECK ((SELECT auth.uid()) = id);
CREATE POLICY "Mentors can delete their own row"
  ON public.mentor_users FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = id);
CREATE POLICY "Admins can read all mentor users"
  ON public.mentor_users FOR SELECT TO authenticated
  USING (public.is_mentoo_admin());

-- mentor_bots
CREATE POLICY "Mentors can read their own bot"
  ON public.mentor_bots FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = mentor_user_id);
CREATE POLICY "Mentees can read active verified bots"
  ON public.mentor_bots FOR SELECT TO authenticated
  USING (is_active = true AND verified = true);
CREATE POLICY "Mentors can create their own bot"
  ON public.mentor_bots FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = mentor_user_id);
CREATE POLICY "Mentors can update their own bot"
  ON public.mentor_bots FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = mentor_user_id)
  WITH CHECK ((SELECT auth.uid()) = mentor_user_id);
CREATE POLICY "Mentors can delete their own bot"
  ON public.mentor_bots FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = mentor_user_id);
CREATE POLICY "Admins can read all mentor bots"
  ON public.mentor_bots FOR SELECT TO authenticated
  USING (public.is_mentoo_admin());

-- chat_sessions
CREATE POLICY "Mentees can read their own sessions"
  ON public.chat_sessions FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = mentee_id);
CREATE POLICY "Mentors can read sessions of their bot"
  ON public.chat_sessions FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.mentor_bots b
      WHERE b.id = mentor_bot_id AND b.mentor_user_id = (SELECT auth.uid())
    )
  );
CREATE POLICY "Mentees can create their own sessions"
  ON public.chat_sessions FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = mentee_id);
CREATE POLICY "Mentees can update their own sessions"
  ON public.chat_sessions FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = mentee_id)
  WITH CHECK ((SELECT auth.uid()) = mentee_id);
CREATE POLICY "Mentees can delete their own sessions"
  ON public.chat_sessions FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = mentee_id);
CREATE POLICY "Admins can read all chat sessions"
  ON public.chat_sessions FOR SELECT TO authenticated
  USING (public.is_mentoo_admin());

-- chat_messages
CREATE POLICY "Mentees can read messages in their sessions"
  ON public.chat_messages FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.chat_sessions s
      WHERE s.id = session_id AND s.mentee_id = (SELECT auth.uid())
    )
  );
CREATE POLICY "Mentors can read messages of their bot sessions"
  ON public.chat_messages FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.chat_sessions s
      JOIN public.mentor_bots b ON b.id = s.mentor_bot_id
      WHERE s.id = session_id AND b.mentor_user_id = (SELECT auth.uid())
    )
  );
CREATE POLICY "Mentees can insert messages in their sessions"
  ON public.chat_messages FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.chat_sessions s
      WHERE s.id = session_id AND s.mentee_id = (SELECT auth.uid())
    )
  );
CREATE POLICY "Mentees can update messages in their sessions"
  ON public.chat_messages FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.chat_sessions s
      WHERE s.id = session_id AND s.mentee_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.chat_sessions s
      WHERE s.id = session_id AND s.mentee_id = (SELECT auth.uid())
    )
  );
CREATE POLICY "Mentees can delete messages in their sessions"
  ON public.chat_messages FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.chat_sessions s
      WHERE s.id = session_id AND s.mentee_id = (SELECT auth.uid())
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

-- admin_users
CREATE POLICY "Admins can read admin_users"
  ON public.admin_users FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = id);

-- -----------------------------------------------------------------------------
-- 8) Storage: bucket + policy (idempotent; file lama di bucket tidak ikut terhapus)
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'mentor-cv',
  'mentor-cv',
  false,
  10485760,
  ARRAY['application/pdf']
)
ON CONFLICT (id) DO UPDATE SET
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Mentors can read their own CV" ON storage.objects;
DROP POLICY IF EXISTS "Mentors can upload their own CV" ON storage.objects;
DROP POLICY IF EXISTS "Mentors can replace their own CV" ON storage.objects;
DROP POLICY IF EXISTS "Mentors can delete their own CV" ON storage.objects;

CREATE POLICY "Mentors can read their own CV" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'mentor-cv'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "Mentors can upload their own CV" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'mentor-cv'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "Mentors can replace their own CV" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'mentor-cv'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'mentor-cv'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "Mentors can delete their own CV" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'mentor-cv'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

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

NOTIFY pgrst, 'reload schema';

COMMIT;

-- -----------------------------------------------------------------------------
-- Cek hasil (jalankan setelah COMMIT; semua harus 0 dan tipe uuid)
-- -----------------------------------------------------------------------------
--   SELECT 'mentee_users' t, count(*) FROM public.mentee_users
--   UNION ALL SELECT 'mentor_users', count(*) FROM public.mentor_users
--   UNION ALL SELECT 'admin_users', count(*) FROM public.admin_users
--   UNION ALL SELECT 'mentor_bots', count(*) FROM public.mentor_bots
--   UNION ALL SELECT 'chat_sessions', count(*) FROM public.chat_sessions
--   UNION ALL SELECT 'chat_messages', count(*) FROM public.chat_messages
--   UNION ALL SELECT 'knowledge', count(*) FROM public.knowledge;
--
--   SELECT table_name, column_name, data_type, udt_name
--   FROM information_schema.columns
--   WHERE table_schema = 'public'
--     AND table_name IN ('mentee_users','mentor_users','admin_users','mentor_bots',
--                        'chat_sessions','chat_messages','knowledge')
--     AND (data_type = 'uuid' OR udt_name = '_uuid' OR data_type = 'ARRAY')
--   ORDER BY table_name, column_name;
