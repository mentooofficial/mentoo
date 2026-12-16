-- =============================================================================
-- Mentoo: wallet coin mentee + pembelian paket (jalankan MANUAL di SQL Editor)
-- =============================================================================
-- 1) Kolom mentee_users.coins (default 100) — bonus daftar.
-- 2) Tabel coin_purchases: riwayat pembelian + metode pembayaran.
-- 3) RPC confirm_coin_purchase(p_package_id, p_payment_method):
--      menambah coin ke wallet pembeli + menyimpan riwayat.
-- 4) Trigger handle_new_user memberi 100 coin saat sign-up.
-- 5) Kolom coins tidak bisa diubah langsung dari client (hanya lewat RPC).
--
-- Paket (harus sama dengan src/lib/coins.ts):
--   c180  → Rp 20.000  → 180 coin
--   c350  → Rp 30.000  → 350 coin
--   c1100 → Rp 100.000 → 1100 coin
-- Bonus daftar: 100 coin (bukan paket beli).
-- Jika tabel/RPC lama sudah terpasang, jalankan juga sql/coin_packages_update.sql.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1) Kolom wallet
-- -----------------------------------------------------------------------------
ALTER TABLE public.mentee_users
  ADD COLUMN IF NOT EXISTS coins integer NOT NULL DEFAULT 100
  CHECK (coins >= 0);

-- Pengguna lama: pastikan saldo tidak negatif (nilai default 100 sudah terisi saat ADD COLUMN).
UPDATE public.mentee_users SET coins = 100 WHERE coins < 0;

-- Client boleh baca coins, tapi tidak boleh menulis langsung (INSERT/UPDATE tanpa kolom coins).
REVOKE INSERT, UPDATE ON public.mentee_users FROM authenticated;
GRANT INSERT (
  id, email, full_name, nickname, interest_field, my_mentors, explanation_style
) ON public.mentee_users TO authenticated;
-- my_mentors / coins hanya lewat RPC (unlock_mentor_bot / confirm_coin_purchase).
GRANT UPDATE (
  email, full_name, nickname, interest_field, explanation_style
) ON public.mentee_users TO authenticated;

-- -----------------------------------------------------------------------------
-- 2) Riwayat pembelian
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_type text;
BEGIN
  SELECT CASE WHEN data_type = 'uuid' THEN 'uuid' ELSE 'text' END
    INTO v_type
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'mentee_users' AND column_name = 'id';

  IF v_type IS NULL THEN
    RAISE EXCEPTION 'Tabel public.mentee_users belum ada.';
  END IF;

  EXECUTE format($f$
    CREATE TABLE IF NOT EXISTS public.coin_purchases (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      mentee_id %s NOT NULL REFERENCES public.mentee_users(id) ON DELETE CASCADE,
      package_id text NOT NULL
        CHECK (package_id IN ('c180', 'c350', 'c1100', 'c100', 'c300', 'c500')),
      coins integer NOT NULL CHECK (coins > 0),
      price_idr integer NOT NULL CHECK (price_idr > 0),
      payment_method text NOT NULL CHECK (char_length(btrim(payment_method)) BETWEEN 1 AND 60),
      status text NOT NULL DEFAULT 'paid'
        CHECK (status IN ('paid', 'failed', 'cancelled')),
      created_date timestamptz NOT NULL DEFAULT now()
    )
  $f$, v_type);
END
$$;

CREATE INDEX IF NOT EXISTS coin_purchases_mentee_idx
  ON public.coin_purchases (mentee_id, created_date DESC);

GRANT SELECT ON public.coin_purchases TO authenticated;
GRANT ALL ON public.coin_purchases TO service_role;

ALTER TABLE public.coin_purchases ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Mentees can read their coin purchases" ON public.coin_purchases;
CREATE POLICY "Mentees can read their coin purchases"
  ON public.coin_purchases FOR SELECT TO authenticated
  USING (mentee_id::text = (SELECT auth.uid())::text);

DROP POLICY IF EXISTS "Admins can read all coin purchases" ON public.coin_purchases;
CREATE POLICY "Admins can read all coin purchases"
  ON public.coin_purchases FOR SELECT TO authenticated
  USING (public.is_mentoo_admin());

-- Tidak ada INSERT/UPDATE langsung dari client — hanya lewat RPC.

-- -----------------------------------------------------------------------------
-- 3) RPC konfirmasi pembelian
-- -----------------------------------------------------------------------------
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

-- -----------------------------------------------------------------------------
-- 4) Sign-up: isi 100 coin (ganti fungsi yang ada, kolom lain tetap sama)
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

    INSERT INTO public.mentee_users (id, full_name, email, interest_field, coins)
    VALUES (
      NEW.id,
      _name,
      left(coalesce(NEW.email, ''), 255),
      _interests,
      100
    )
    ON CONFLICT (id) DO NOTHING;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'handle_new_user failed for %: %', NEW.id, SQLERRM;
  END;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;

NOTIFY pgrst, 'reload schema';

-- Cek:
--   select id, email, coins from public.mentee_users order by created_date desc limit 10;
--   select * from public.coin_purchases order by created_date desc limit 10;
