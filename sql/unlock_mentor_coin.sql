-- =============================================================================
-- Mentoo: unlock mentor = 50 coin (jalankan MANUAL di SQL Editor)
-- =============================================================================
-- RPC unlock_mentor_bot(p_bot_id):
--   * cek mentee login + bot aktif & terverifikasi
--   * jika sudah unlock → no-op, kembalikan saldo
--   * jika coin < 50 → exception insufficient_coins
--   * potong 50 coin + tambah bot id ke my_mentors (atomik)
-- Client tidak lagi bisa UPDATE my_mentors langsung (hanya lewat RPC).
-- Revenue split 30/70: jalankan juga sql/mentor_access_and_revenue.sql
-- =============================================================================

-- Client boleh baca, tapi tidak menulis my_mentors / coins sendiri.
REVOKE UPDATE ON public.mentee_users FROM authenticated;
GRANT UPDATE (
  email, full_name, nickname, interest_field, explanation_style
) ON public.mentee_users TO authenticated;

CREATE OR REPLACE FUNCTION public.unlock_mentor_bot(p_bot_id text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid text := auth.uid()::text;
  v_cost integer := 50;
  v_balance integer;
  v_already boolean;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  IF p_bot_id IS NULL OR btrim(p_bot_id) = '' THEN
    RAISE EXCEPTION 'invalid_bot';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.mentor_bots b
    WHERE b.id::text = p_bot_id
      AND b.is_active IS TRUE
      AND b.verified IS TRUE
  ) THEN
    RAISE EXCEPTION 'bot_unavailable';
  END IF;

  SELECT m.coins INTO v_balance
  FROM public.mentee_users m
  WHERE m.id::text = uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_a_mentee';
  END IF;

  -- Sudah pernah dibuka: jangan potong coin lagi (uuid[] atau text[]).
  SELECT EXISTS (
    SELECT 1
    FROM public.mentee_users m
    CROSS JOIN LATERAL unnest(coalesce(m.my_mentors, '{}')) AS mid
    WHERE m.id::text = uid AND mid::text = p_bot_id
  ) INTO v_already;

  IF v_already THEN
    RETURN v_balance;
  END IF;

  IF v_balance < v_cost THEN
    RAISE EXCEPTION 'insufficient_coins';
  END IF;

  -- Append dengan cast ke tipe elemen array yang ada di kolom.
  UPDATE public.mentee_users m
  SET
    coins = m.coins - v_cost,
    my_mentors = coalesce(m.my_mentors, '{}') || ARRAY[
      (SELECT b.id FROM public.mentor_bots b WHERE b.id::text = p_bot_id LIMIT 1)
    ]
  WHERE m.id::text = uid
  RETURNING m.coins INTO v_balance;

  RETURN v_balance;
END;
$$;

REVOKE ALL ON FUNCTION public.unlock_mentor_bot(text) FROM public;
GRANT EXECUTE ON FUNCTION public.unlock_mentor_bot(text) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
