-- =============================================================================
-- Mentoo: mentee boleh baca Twin Vault aktif untuk chat Mentor-Twin
-- Jalankan MANUAL di Supabase SQL Editor (aman diulang).
-- =============================================================================
-- RPC get_mentor_chat_context(p_bot_id):
--   Mengembalikan nama, prompt, personalitas, dan entri knowledge yang is_enabled
--   HANYA jika pemanggil:
--     * pemilik mentor bot itu, ATAU
--     * mentee yang sudah unlock bot (my_mentors berisi bot id)
-- Digunakan sebelum memanggil OpenRouter agar jawaban mengikuti vault tiap mentor.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.get_mentor_chat_context(p_bot_id text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid text := auth.uid()::text;
  bot record;
  allowed boolean := false;
  docs jsonb;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT b.id, b.name, b.prompt, b.personality, b.mentor_user_id, b.is_active, b.verified
    INTO bot
  FROM public.mentor_bots b
  WHERE b.id::text = p_bot_id;

  IF bot.id IS NULL THEN
    RAISE EXCEPTION 'bot_not_found';
  END IF;

  IF bot.mentor_user_id::text = uid THEN
    allowed := true;
  ELSIF EXISTS (
    SELECT 1
    FROM public.mentee_users m
    CROSS JOIN LATERAL unnest(m.my_mentors) AS mid
    WHERE m.id::text = uid AND mid::text = p_bot_id
  ) THEN
    allowed := true;
  ELSIF public.is_mentoo_admin() THEN
    allowed := true;
  END IF;

  IF NOT allowed THEN
    RAISE EXCEPTION 'not_allowed';
  END IF;

  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'title', k.title,
      'type', k.type,
      'content', k.content,
      'extracted_text', k.extracted_text
    )
    ORDER BY k.created_date
  ), '[]'::jsonb)
  INTO docs
  FROM public.knowledge k
  WHERE k.mentor_bot_id::text = bot.id::text
    AND k.is_enabled = true;

  RETURN jsonb_build_object(
    'id', bot.id,
    'name', bot.name,
    'prompt', bot.prompt,
    'personality', bot.personality,
    'is_active', bot.is_active,
    'verified', bot.verified,
    'knowledge', docs
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_mentor_chat_context(text) FROM public;
GRANT EXECUTE ON FUNCTION public.get_mentor_chat_context(text) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';

-- Cek (sebagai mentee yang sudah unlock):
--   select public.get_mentor_chat_context('<bot_id>');
