-- =============================================================================
-- Mentoo: ubah SEMUA kolom uuid -> text supaya BEBAS DIISI (angka / huruf)
-- Jalankan MANUAL di Supabase SQL Editor (sekali, seluruh file). BACKUP DULU.
-- =============================================================================
-- Kenapa text, bukan numeric? uuid tidak bisa di-cast ke numeric, dan
-- mentee_users.id / mentor_users.id / admin_users.id = auth.users.id (uuid).
-- text bisa diisi '1', '2', 'A-001', dst, dan id lama tetap terbaca.
--
-- Yang dilakukan (semua dalam satu transaksi, gagal = tidak ada yang berubah):
--   1. Hapus trigger/fungsi yang bergantung pada tipe uuid
--   2. Hapus semua policy RLS pada tabel Mentoo (wajib sebelum ALTER TYPE)
--   3. Hapus semua foreign key (supaya kolom benar-benar bebas diisi)
--   4. uuid -> text, uuid[] -> text[]
--   5. Buat ulang fungsi + policy RLS versi text
--
-- Setelah ini JANGAN jalankan ulang: mentoo_schema_v2.sql, knowledge_table.sql,
-- admin_read_access.sql, admin_mentor_verify.sql, chat_access_extras.sql
-- (file-file itu membuat ulang tipe uuid).
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1) Trigger & fungsi (trigger dulu, baru fungsi)
-- ---------------------------------------------------------------------------
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user();
DROP FUNCTION IF EXISTS public.admin_set_mentor_active(uuid, boolean);
DROP FUNCTION IF EXISTS public.admin_set_mentor_verified(uuid, boolean);

-- ---------------------------------------------------------------------------
-- 2) Hapus semua policy RLS di tabel Mentoo (dibuat ulang di langkah 5)
-- ---------------------------------------------------------------------------
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN (
        'mentee_users', 'mentor_users', 'mentor_bots',
        'chat_sessions', 'chat_messages', 'knowledge', 'admin_users'
      )
  LOOP
    EXECUTE format('DROP POLICY %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
  END LOOP;
END
$$;

-- ---------------------------------------------------------------------------
-- 3) Hapus semua foreign key pada tabel Mentoo (termasuk ke auth.users)
-- ---------------------------------------------------------------------------
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN
    SELECT con.conname, cl.relname AS table_name
    FROM pg_constraint con
    JOIN pg_class cl ON cl.oid = con.conrelid
    JOIN pg_namespace ns ON ns.oid = cl.relnamespace
    WHERE con.contype = 'f'
      AND ns.nspname = 'public'
      AND cl.relname IN (
        'mentee_users', 'mentor_users', 'mentor_bots',
        'chat_sessions', 'chat_messages', 'knowledge', 'admin_users'
      )
  LOOP
    EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', r.table_name, r.conname);
  END LOOP;
END
$$;

-- ---------------------------------------------------------------------------
-- 4) Ubah tipe kolom
--    uuid    -> text
--    uuid[]  -> text[]  (information_schema: data_type = 'ARRAY', udt_name = '_uuid')
-- ---------------------------------------------------------------------------
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN
    SELECT table_name, column_name, data_type
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name IN (
        'mentee_users', 'mentor_users', 'mentor_bots',
        'chat_sessions', 'chat_messages', 'knowledge', 'admin_users'
      )
      AND (data_type = 'uuid' OR (data_type = 'ARRAY' AND udt_name = '_uuid'))
  LOOP
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I DROP DEFAULT',
                   r.table_name, r.column_name);

    IF r.data_type = 'uuid' THEN
      EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I TYPE text USING %I::text',
                     r.table_name, r.column_name, r.column_name);
    ELSE
      EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I TYPE text[] USING %I::text[]',
                     r.table_name, r.column_name, r.column_name);
      EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I SET DEFAULT ''{}''',
                     r.table_name, r.column_name);
    END IF;
  END LOOP;
END
$$;

-- ---------------------------------------------------------------------------
-- 5a) Fungsi versi text
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_mentoo_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admin_users WHERE id = auth.uid()::text
  );
$$;

REVOKE ALL ON FUNCTION public.is_mentoo_admin() FROM public;
GRANT EXECUTE ON FUNCTION public.is_mentoo_admin() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.bootstrap_mentoo_admin()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid text := auth.uid()::text;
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

CREATE OR REPLACE FUNCTION public.admin_set_mentor_active(
  p_mentor_id text,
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
  SET status = CASE WHEN p_active THEN 'active' ELSE 'inactive' END,
      updated_date = now()
  WHERE id = p_mentor_id;
  GET DIAGNOSTICS updated_users = ROW_COUNT;

  IF updated_users = 0 THEN
    RETURN false;
  END IF;

  UPDATE public.mentor_bots
  SET is_active = p_active,
      verified = p_active,
      updated_date = now()
  WHERE mentor_user_id = p_mentor_id;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_mentor_active(text, boolean) FROM public;
GRANT EXECUTE ON FUNCTION public.admin_set_mentor_active(text, boolean) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_set_mentor_verified(
  p_mentor_id text,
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
  SET verified = p_verified,
      is_active = p_verified,
      updated_date = now()
  WHERE mentor_user_id = p_mentor_id;
  GET DIAGNOSTICS updated_bots = ROW_COUNT;

  IF updated_bots = 0 THEN
    RETURN false;
  END IF;

  UPDATE public.mentor_users
  SET status = CASE WHEN p_verified THEN 'active' ELSE 'inactive' END,
      updated_date = now()
  WHERE id = p_mentor_id;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_mentor_verified(text, boolean) FROM public;
GRANT EXECUTE ON FUNCTION public.admin_set_mentor_verified(text, boolean) TO authenticated, service_role;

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
    VALUES (NEW.id::text, _name, left(coalesce(NEW.email, ''), 255), _interests)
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

-- ---------------------------------------------------------------------------
-- 5b) Policy RLS versi text
-- ---------------------------------------------------------------------------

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

COMMIT;

-- Cek hasil (opsional) - seharusnya tidak ada baris uuid tersisa:
--   SELECT table_name, column_name, data_type, udt_name
--   FROM information_schema.columns
--   WHERE table_schema = 'public' AND (data_type = 'uuid' OR udt_name = '_uuid');
