-- =============================================================================
-- Mentoo: 1 coin per chat turn (pesan mentee + 1 jawaban mentor)
-- Jalankan MANUAL di SQL Editor.
-- =============================================================================
-- RPC spend_chat_coin(p_bot_id):
--   * mentee harus sudah unlock bot tersebut
--   * potong 1 coin dari wallet
--   * insufficient_coins bila saldo < 1
-- Dipanggil dari client sebelum insert pesan + generate jawaban.
-- Revenue split 30/70: jalankan juga sql/mentor_access_and_revenue.sql
-- =============================================================================

CREATE OR REPLACE FUNCTION public.spend_chat_coin(p_bot_id text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid text := auth.uid()::text;
  v_cost integer := 1;
  v_balance integer;
  v_unlocked boolean;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  IF p_bot_id IS NULL OR btrim(p_bot_id) = '' THEN
    RAISE EXCEPTION 'invalid_bot';
  END IF;

  SELECT m.coins INTO v_balance
  FROM public.mentee_users m
  WHERE m.id::text = uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_a_mentee';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.mentee_users m
    CROSS JOIN LATERAL unnest(coalesce(m.my_mentors, '{}')) AS mid
    WHERE m.id::text = uid AND mid::text = p_bot_id
  ) INTO v_unlocked;

  IF NOT v_unlocked THEN
    RAISE EXCEPTION 'mentor_not_unlocked';
  END IF;

  IF v_balance < v_cost THEN
    RAISE EXCEPTION 'insufficient_coins';
  END IF;

  UPDATE public.mentee_users
  SET coins = coins - v_cost
  WHERE id::text = uid
  RETURNING coins INTO v_balance;

  RETURN v_balance;
END;
$$;

REVOKE ALL ON FUNCTION public.spend_chat_coin(text) FROM public;
GRANT EXECUTE ON FUNCTION public.spend_chat_coin(text) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
