-- =============================================================================
-- Mentoo: akses chat tambahan (jalankan MANUAL di SQL Editor setelah v2)
-- =============================================================================
-- 1) Mentor bisa baca nama mentee yang pernah chat dengan bot-nya (untuk Riwayat).
-- 2) Sinkronisasi last_message/title session lebih andal (SECURITY DEFINER).
-- =============================================================================

DROP POLICY IF EXISTS "Mentors can read mentees who chat with their bot" ON public.mentee_users;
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

-- Admin baca semua sesi/pesan (dashboard)
DROP POLICY IF EXISTS "Admins can read all chat sessions" ON public.chat_sessions;
CREATE POLICY "Admins can read all chat sessions"
  ON public.chat_sessions FOR SELECT TO authenticated
  USING (public.is_mentoo_admin());

DROP POLICY IF EXISTS "Admins can read all chat messages" ON public.chat_messages;
CREATE POLICY "Admins can read all chat messages"
  ON public.chat_messages FOR SELECT TO authenticated
  USING (public.is_mentoo_admin());

CREATE OR REPLACE FUNCTION public.sync_chat_session_from_messages()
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
