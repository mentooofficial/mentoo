-- =============================================================================
-- Mentoo: update paket coin (jalankan MANUAL di SQL Editor setelah coin_wallet.sql)
-- =============================================================================
-- Paket baru (harus sama dengan src/lib/coins.ts):
--   c180  → Rp 20.000  → 180 coin
--   c350  → Rp 30.000  → 350 coin
--   c1100 → Rp 100.000 → 1100 coin
-- Riwayat lama (c100/c300/c500) tetap terbaca; pembelian baru hanya paket di atas.
-- =============================================================================

ALTER TABLE public.coin_purchases
  DROP CONSTRAINT IF EXISTS coin_purchases_package_id_check;

ALTER TABLE public.coin_purchases
  ADD CONSTRAINT coin_purchases_package_id_check
  CHECK (package_id IN ('c100', 'c300', 'c500', 'c180', 'c350', 'c1100'));

CREATE OR REPLACE FUNCTION public.confirm_coin_purchase(
  p_package_id text,
  p_payment_method text
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid text := auth.uid()::text;
  v_coins integer;
  v_price integer;
  v_method text := left(btrim(coalesce(p_payment_method, '')), 60);
  v_balance integer;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  IF v_method = '' THEN
    RAISE EXCEPTION 'payment_method_required';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.mentee_users WHERE id::text = uid) THEN
    RAISE EXCEPTION 'not_a_mentee';
  END IF;

  CASE p_package_id
    WHEN 'c180'  THEN v_coins := 180;  v_price := 20000;
    WHEN 'c350'  THEN v_coins := 350;  v_price := 30000;
    WHEN 'c1100' THEN v_coins := 1100; v_price := 100000;
    ELSE RAISE EXCEPTION 'invalid_package';
  END CASE;

  INSERT INTO public.coin_purchases (mentee_id, package_id, coins, price_idr, payment_method, status)
  SELECT m.id, p_package_id, v_coins, v_price, v_method, 'paid'
  FROM public.mentee_users m
  WHERE m.id::text = uid;

  UPDATE public.mentee_users
  SET coins = coins + v_coins
  WHERE id::text = uid
  RETURNING coins INTO v_balance;

  RETURN v_balance;
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_coin_purchase(text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.confirm_coin_purchase(text, text) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
