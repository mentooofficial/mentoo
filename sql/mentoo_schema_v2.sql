-- =============================================================================
-- Mentoo schema v2 — ganti tabel lama (jalankan MANUAL di Supabase SQL Editor)
-- =============================================================================
-- Cara run:
--   1. Buka Supabase Dashboard → SQL Editor
--   2. Paste seluruh isi file ini → Run
--   3. Skrip ini DESTRUCTIVE: menghapus data di profiles / mentors /
--      mentor_chatbots / mentor_knowledge / mentees (jika ada)
--
-- Mapping nama konsep → tabel Postgres:
--   MenteeUser   → mentee_users
--   MentorUser   → mentor_users
--   MentorBot    → mentor_bots
--   ChatSession  → chat_sessions
--   ChatMessage  → chat_messages
--
-- ID:
--   mentee_users.id = auth.users.id
--   mentor_users.id = auth.users.id
--   (satu akun bisa punya baris di keduanya)
--
-- mentor_users.status:
--   pending | active | inactive | rejected
--   (nilai "aktif" di UI = active)
--
-- Relasi:
--   mentee_users → chat_sessions → chat_messages
--   chat_sessions → mentor_bots → mentor_users
--   mentor_bots → mentor_knowledge (Twin Vault)
--
-- Catatan app: kode frontend yang masih query profiles/mentors perlu
-- disesuaikan terpisah setelah SQL ini dijalankan.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1) Drop objek lama (urutan aman karena FK)
-- -----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user();

DROP TRIGGER IF EXISTS mentor_knowledge_limit ON public.mentor_knowledge;
DROP FUNCTION IF EXISTS public.enforce_mentor_knowledge_limit();

DROP TABLE IF EXISTS public.mentor_knowledge CASCADE;
DROP TABLE IF EXISTS public.mentor_chatbots CASCADE;
DROP TABLE IF EXISTS public.mentors CASCADE;
DROP TABLE IF EXISTS public.profiles CASCADE;
DROP TABLE IF EXISTS public.mentees CASCADE;

-- Fungsi updated_at lama diganti agar menulis kolom updated_date
DROP FUNCTION IF EXISTS public.update_updated_at_column() CASCADE;

-- -----------------------------------------------------------------------------
-- 2) Helper: touch updated_date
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

-- -----------------------------------------------------------------------------
-- 3) mentee_users (MenteeUser) — ganti profiles
-- -----------------------------------------------------------------------------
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

CREATE TRIGGER mentee_users_set_updated_date
  BEFORE UPDATE ON public.mentee_users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_date();

GRANT SELECT, INSERT, UPDATE ON public.mentee_users TO authenticated;
GRANT ALL ON public.mentee_users TO service_role;

ALTER TABLE public.mentee_users ENABLE ROW LEVEL SECURITY;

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

-- -----------------------------------------------------------------------------
-- 4) mentor_users (MentorUser) — ganti mentors
-- -----------------------------------------------------------------------------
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

-- status hanya diubah service_role / admin (bukan grant ke authenticated)
GRANT SELECT, DELETE ON public.mentor_users TO authenticated;
GRANT INSERT (id, email, full_name, phone, specialist, cv_url) ON public.mentor_users TO authenticated;
GRANT UPDATE (email, full_name, phone, specialist, cv_url) ON public.mentor_users TO authenticated;
GRANT ALL ON public.mentor_users TO service_role;

ALTER TABLE public.mentor_users ENABLE ROW LEVEL SECURITY;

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

-- -----------------------------------------------------------------------------
-- 5) mentor_bots (MentorBot) — ganti mentor_chatbots (1 bot per mentor)
-- -----------------------------------------------------------------------------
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

-- verified / statistik hanya diubah service_role (admin); mentor isi profil & prompt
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

-- my_mentors di mentee_users merujuk ke mentor_bots.id (tidak di-FK array;
-- validasi aplikasi / import). Index GIN untuk pencarian containment.
CREATE INDEX mentee_users_my_mentors_gin ON public.mentee_users USING gin (my_mentors);

-- -----------------------------------------------------------------------------
-- 6) chat_sessions (ChatSession)
-- -----------------------------------------------------------------------------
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

-- -----------------------------------------------------------------------------
-- 7) chat_messages (ChatMessage)
-- -----------------------------------------------------------------------------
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

-- Sinkronkan message_count + last_message dari isi ChatMessage
CREATE OR REPLACE FUNCTION public.sync_chat_session_from_messages()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  sid uuid;
  cnt integer;
  last_assistant text;
  first_user text;
BEGIN
  sid := COALESCE(NEW.session_id, OLD.session_id);

  SELECT count(*)::integer INTO cnt
  FROM public.chat_messages
  WHERE session_id = sid;

  SELECT left(m.content, 2000) INTO last_assistant
  FROM public.chat_messages m
  WHERE m.session_id = sid AND m.role = 'assistant'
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
    last_message = last_assistant,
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

-- -----------------------------------------------------------------------------
-- 8) mentor_knowledge (Twin Vault) — FK ke mentor_bots
-- -----------------------------------------------------------------------------
CREATE TABLE public.mentor_knowledge (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mentor_bot_id uuid NOT NULL REFERENCES public.mentor_bots(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  content text NOT NULL CHECK (char_length(btrim(content)) BETWEEN 1 AND 20000),
  is_active boolean NOT NULL DEFAULT true,
  created_date timestamptz NOT NULL DEFAULT now(),
  updated_date timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX mentor_knowledge_bot_id_idx
  ON public.mentor_knowledge (mentor_bot_id, created_date);

CREATE TRIGGER mentor_knowledge_set_updated_date
  BEFORE UPDATE ON public.mentor_knowledge
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_date();

GRANT SELECT, INSERT, UPDATE, DELETE ON public.mentor_knowledge TO authenticated;
GRANT ALL ON public.mentor_knowledge TO service_role;

ALTER TABLE public.mentor_knowledge ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Mentors can read their bot knowledge"
  ON public.mentor_knowledge FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.mentor_bots b
      WHERE b.id = mentor_bot_id AND b.mentor_user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Mentors can add their bot knowledge"
  ON public.mentor_knowledge FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.mentor_bots b
      WHERE b.id = mentor_bot_id AND b.mentor_user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Mentors can update their bot knowledge"
  ON public.mentor_knowledge FOR UPDATE TO authenticated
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
  ON public.mentor_knowledge FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.mentor_bots b
      WHERE b.id = mentor_bot_id AND b.mentor_user_id = (SELECT auth.uid())
    )
  );

CREATE OR REPLACE FUNCTION public.enforce_mentor_knowledge_limit()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF (
    SELECT count(*) FROM public.mentor_knowledge WHERE mentor_bot_id = NEW.mentor_bot_id
  ) >= 10 THEN
    RAISE EXCEPTION 'mentor_knowledge_limit' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER mentor_knowledge_limit
  BEFORE INSERT ON public.mentor_knowledge
  FOR EACH ROW EXECUTE FUNCTION public.enforce_mentor_knowledge_limit();

-- -----------------------------------------------------------------------------
-- 9) Auth: buat mentee_users saat user baru (ganti profiles)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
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
-- 10) Storage CV (bucket mentor-cv) — folder = auth.uid()
--     Policy lama mungkin sudah ada; drop+recreate agar idempotent.
-- -----------------------------------------------------------------------------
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

COMMIT;

-- =============================================================================
-- Selesai. Cek cepat (opsional, jalankan terpisah):
--   select table_name from information_schema.tables
--   where table_schema = 'public'
--     and table_name in (
--       'mentee_users','mentor_users','mentor_bots',
--       'chat_sessions','chat_messages','mentor_knowledge'
--     );
-- =============================================================================
