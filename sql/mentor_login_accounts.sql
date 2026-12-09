-- =============================================================================
-- Mentoo: buat akun login untuk SEMUA mentor_users (jalankan MANUAL)
-- =============================================================================
-- Email   : email yang sudah ada di mentor_users.
-- Password: urut berdasarkan created_date (lalu id), yaitu
--           mentor ke-1 = mentoo1, ke-2 = mentoo2, dst.
--
-- Perilaku (aman diulang):
--   * Email belum punya akun di auth.users -> akun dibuat (email sudah
--     terkonfirmasi, jadi bisa langsung login).
--   * Email sudah punya akun -> PASSWORD-nya diganti sesuai urutan di atas.
--   * Akun baru memakai id = mentor_users.id bila id itu berbentuk uuid.
--     Aplikasi mencari baris mentor dengan id = akun yang login, jadi id
--     mentor HARUS sama dengan id akun.
--   * Jika id mentor BUKAN uuid (mis. "MNT-001"), akun tidak bisa memakai id
--     itu. Secara bawaan id TIDAK diubah, hanya muncul NOTICE + daftar di hasil
--     akhir. Ubah v_rekey menjadi true agar mentor_users.id (dan
--     mentor_bots.mentor_user_id) diganti mengikuti id akun.
--   * Baris mentee kosong yang otomatis dibuat trigger untuk akun baru ini
--     dihapus lagi (hanya jika kosong dan belum punya chat).
-- Ganti password setelah login pertama untuk akun sungguhan.
-- =============================================================================

DO $$
DECLARE
  v_rekey constant boolean := false;   -- true = samakan id mentor dengan id akun

  r            record;
  v_uid        uuid;
  v_exists     boolean;
  v_pw         text;
  v_has_pid    boolean;
  v_created    uuid[] := '{}';
  v_made       integer := 0;
  v_updated    integer := 0;
  v_mismatch   integer := 0;
BEGIN
  SET LOCAL search_path = public, auth, extensions;

  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'auth' AND table_name = 'identities' AND column_name = 'provider_id'
  ) INTO v_has_pid;

  IF v_rekey THEN
    -- id mentor_bots ikut berubah saat id mentor_users diganti
    ALTER TABLE public.mentor_bots DROP CONSTRAINT IF EXISTS mentor_bots_mentor_user_id_fkey;
    ALTER TABLE public.mentor_bots
      ADD CONSTRAINT mentor_bots_mentor_user_id_fkey
      FOREIGN KEY (mentor_user_id) REFERENCES public.mentor_users(id)
      ON UPDATE CASCADE ON DELETE CASCADE NOT VALID;
  END IF;

  FOR r IN
    SELECT id::text AS mid,
           lower(btrim(email)) AS em,
           row_number() OVER (ORDER BY created_date, id::text) AS n
    FROM public.mentor_users
    ORDER BY created_date, id::text
  LOOP
    IF r.em IS NULL OR r.em = '' THEN
      RAISE NOTICE 'Mentor % dilewati: email kosong.', r.mid;
      CONTINUE;
    END IF;

    v_pw := 'mentoo' || r.n;
    v_uid := NULL;

    SELECT id INTO v_uid FROM auth.users WHERE lower(email) = r.em ORDER BY created_at LIMIT 1;

    IF v_uid IS NULL THEN
      IF r.mid ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
         AND NOT EXISTS (SELECT 1 FROM auth.users WHERE id = r.mid::uuid) THEN
        v_uid := r.mid::uuid;
      ELSE
        v_uid := gen_random_uuid();
      END IF;

      INSERT INTO auth.users (
        instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, recovery_token, email_change, email_change_token_new
      ) VALUES (
        '00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated',
        r.em, crypt(v_pw, gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(),
        '', '', '', ''
      );
      v_created := v_created || v_uid;
      v_made := v_made + 1;
    ELSE
      UPDATE auth.users
      SET encrypted_password = crypt(v_pw, gen_salt('bf')),
          email_confirmed_at = coalesce(email_confirmed_at, now()),
          updated_at = now()
      WHERE id = v_uid;
      v_updated := v_updated + 1;
    END IF;

    -- identitas email (dibutuhkan login email/password)
    SELECT EXISTS (
      SELECT 1 FROM auth.identities WHERE user_id = v_uid AND provider = 'email'
    ) INTO v_exists;

    IF NOT v_exists THEN
      IF v_has_pid THEN
        INSERT INTO auth.identities (
          id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at
        ) VALUES (
          gen_random_uuid(), v_uid, v_uid::text, 'email',
          jsonb_build_object('sub', v_uid::text, 'email', r.em, 'email_verified', true),
          now(), now(), now()
        );
      ELSE
        INSERT INTO auth.identities (
          id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at
        ) VALUES (
          v_uid::text, v_uid,
          jsonb_build_object('sub', v_uid::text, 'email', r.em, 'email_verified', true),
          'email', now(), now(), now()
        );
      END IF;
    END IF;

    -- id mentor harus sama dengan id akun
    IF v_uid::text <> r.mid THEN
      IF v_rekey THEN
        UPDATE public.mentor_users SET id = v_uid::text WHERE id::text = r.mid;
        UPDATE public.mentor_bots SET mentor_user_id = v_uid::text WHERE mentor_user_id::text = r.mid;
        RAISE NOTICE 'Mentor % (%): id diganti ke %', r.em, r.mid, v_uid;
      ELSE
        v_mismatch := v_mismatch + 1;
        RAISE NOTICE 'Mentor % : id mentor (%) berbeda dari id akun (%). Login berhasil tapi portal mentor belum menemukan datanya; jalankan ulang dengan v_rekey = true.',
          r.em, r.mid, v_uid;
      END IF;
    END IF;
  END LOOP;

  -- hapus baris mentee kosong yang dibuat trigger untuk akun baru ini
  IF cardinality(v_created) > 0 THEN
    DELETE FROM public.mentee_users m
    WHERE m.id::text = ANY (SELECT x::text FROM unnest(v_created) AS x)
      AND btrim(coalesce(m.full_name, '')) = ''
      AND coalesce(cardinality(m.interest_field), 0) = 0
      AND NOT EXISTS (SELECT 1 FROM public.chat_sessions s WHERE s.mentee_id::text = m.id::text);
  END IF;

  RAISE NOTICE 'Selesai: % akun dibuat, % password diperbarui, % id mentor belum cocok.',
    v_made, v_updated, v_mismatch;
END
$$;

NOTIFY pgrst, 'reload schema';

-- -----------------------------------------------------------------------------
-- Hasil: daftar login. "id_cocok" harus true untuk semua mentor.
-- -----------------------------------------------------------------------------
SELECT m.full_name,
       m.email,
       'mentoo' || row_number() OVER (ORDER BY m.created_date, m.id::text) AS password,
       (u.id IS NOT NULL) AS akun_ada,
       (u.id::text = m.id::text) AS id_cocok
FROM public.mentor_users m
LEFT JOIN auth.users u ON lower(u.email) = lower(btrim(m.email))
ORDER BY m.created_date, m.id::text;
