import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type CSSProperties, type FormEvent } from "react";

import { Brand, InterestPicker } from "@/components/mentoo/mentee-profile";
import { Icon, pageHead, type IconName } from "@/components/mentoo/ui";
import { supabase } from "@/integrations/supabase/browser-client";
import { clearAdminLogin, isAdminEmail, markAdminLogin } from "@/lib/admin-access";
import { coinPackage, type CoinPackageId } from "@/lib/coins";
import { MIN_PASSWORD, fieldErrors, signInSchema, signUpSchema } from "@/lib/mentee-profile";
import { mentorAccountSchema } from "@/lib/mentor-profile";

type Mode = "masuk" | "daftar";

export const Route = createFileRoute("/auth")({
  // `tujuan=mentor|admin` aims sign-in at that portal after the session starts.
  ssr: false,
  validateSearch: (
    search: Record<string, unknown>,
  ): { tujuan?: "mentor" | "admin"; next?: string; mode?: Mode } => {
    const out: { tujuan?: "mentor" | "admin"; next?: string; mode?: Mode } = {};
    if (search["tujuan"] === "mentor" || search["tujuan"] === "admin") out.tujuan = search["tujuan"];
    // After sign-in, return the buyer to the coin checkout (or another mentee page).
    if (typeof search["next"] === "string" && search["next"].startsWith("/mentee")) {
      out.next = search["next"];
    }
    if (search["mode"] === "masuk" || search["mode"] === "daftar") out.mode = search["mode"];
    return out;
  },
  head: () =>
    pageHead("Masuk atau Daftar – Mentoo", "Masuk ke akun Mentoo atau daftar sebagai mentee maupun mentor."),
  component: AuthPage,
});

// Tiap portal punya warna, label, dan ikon sendiri supaya mudah dibedakan.
const PORTALS: Record<
  "mentee" | "mentor" | "admin",
  { label: string; desc: string; color: string; light: string; icon: IconName }
> = {
  mentee: {
    label: "Mentee",
    desc: "Portal untuk mencari dan chat dengan mentor",
    color: "#0b6fe8",
    light: "#e6f0fd",
    icon: "users",
  },
  mentor: {
    label: "Mentor",
    desc: "Portal untuk mengelola Mentor AI dan Twin Vault",
    color: "#f97316",
    light: "#fff1e6",
    icon: "star",
  },
  admin: {
    label: "Admin",
    desc: "Portal khusus pengelola Mentoo",
    color: "#7c3aed",
    light: "#f3e8ff",
    icon: "db",
  },
};

const ADMIN_ONLY_MESSAGE = "Portal admin hanya dapat diakses oleh akun admin Mentoo.";

function authMessage(error: { message: string; code?: string | undefined }): string {
  const m = error.message.toLowerCase();
  const code = error.code ?? "";
  if (code === "invalid_credentials" || m.includes("invalid login credentials"))
    return "Email atau kata sandi salah.";
  if (code === "email_not_confirmed" || m.includes("email not confirmed"))
    return "Email belum dikonfirmasi. Buka tautan konfirmasi yang kami kirim ke emailmu.";
  if (code === "user_already_exists" || m.includes("already registered") || m.includes("already been registered"))
    return "Email ini sudah terdaftar. Silakan masuk.";
  if (code === "email_address_invalid" || (m.includes("email address") && m.includes("invalid")))
    return "Alamat email ini tidak diterima. Gunakan alamat email aktif milikmu.";
  if (code === "over_email_send_rate_limit" || m.includes("email rate limit"))
    return "Batas pengiriman email konfirmasi sedang tercapai, jadi pendaftaran belum bisa diproses. Coba lagi sekitar satu jam lagi.";
  if (code === "over_request_rate_limit" || m.includes("rate limit") || m.includes("security purposes"))
    return "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.";
  if (code === "weak_password" || m.includes("password"))
    return "Kata sandi tidak memenuhi syarat. Coba kata sandi lain.";
  return "Terjadi kendala. Periksa koneksi lalu coba lagi.";
}

function AuthPage() {
  const navigate = useNavigate();
  const { tujuan, next, mode: modeFromUrl } = Route.useSearch();
  const forMentor = tujuan === "mentor";
  const forAdmin = tujuan === "admin";
  const forMentee = !forMentor && !forAdmin;
  const accountOnly = forMentor || forAdmin;
  const portal = forAdmin ? PORTALS.admin : forMentor ? PORTALS.mentor : PORTALS.mentee;
  const [mode, setMode] = useState<Mode>(modeFromUrl ?? "masuk");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [interests, setInterests] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [existingEmail, setExistingEmail] = useState<string | null>(null);

  async function goAfterAuth() {
    if (forMentor) return navigate({ to: "/mentor", replace: true });
    if (forAdmin) return navigate({ to: "/admin", replace: true });
    // After sign-in/sign-up, return coin buyers to the package they picked.
    if (next?.startsWith("/mentee/beli-coin")) {
      const url = new URL(next, "http://local");
      const paket = url.searchParams.get("paket");
      return navigate({
        to: "/mentee/beli-coin",
        search: paket && coinPackage(paket) ? { paket: paket as CoinPackageId } : {},
        replace: true,
      });
    }
    return navigate({ to: "/mentee", replace: true });
  }

  // Keep the form tab in sync with ?mode= on the URL (homepage links to mode=masuk).
  useEffect(() => {
    if (modeFromUrl) setMode(modeFromUrl);
  }, [modeFromUrl]);

  // Mentor: if already signed in, go straight to the portal.
  // Admin: always show the form (fresh admin sign-in required).
  // Mentee: stay on this page so they can choose Masuk or Daftar (and switch accounts).
  useEffect(() => {
    if (forAdmin || forMentee) return;
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (active && data.session) void goAfterAuth();
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (session && (event === "SIGNED_IN" || event === "INITIAL_SESSION" || event === "TOKEN_REFRESHED")) {
        void goAfterAuth();
      }
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate, forAdmin, forMentor, forMentee, next]);

  // Mentee only: detect an existing session so we can offer "Lanjutkan" vs "Ganti akun".
  useEffect(() => {
    if (!forMentee) return;
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setExistingEmail(data.session?.user.email ?? null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setExistingEmail(session?.user.email ?? null);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [forMentee]);

  function switchMode(nextMode: Mode) {
    setMode(nextMode);
    setErrors({});
    setSentTo(null);
    void navigate({
      to: "/auth",
      search: (prev) => ({
        ...prev,
        mode: nextMode,
      }),
      replace: true,
    });
  }

  async function switchAccount() {
    setBusy(true);
    clearAdminLogin();
    await supabase.auth.signOut();
    setExistingEmail(null);
    setBusy(false);
    switchMode("masuk");
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (mode === "masuk") {
      const parsed = signInSchema.safeParse({ email, password });
      if (!parsed.success) return setErrors(fieldErrors(parsed.error));
      setErrors({});
      if (forAdmin && !isAdminEmail(parsed.data.email)) {
        // Checked before signing in, so another account's session is left alone.
        return setErrors({ form: ADMIN_ONLY_MESSAGE });
      }
      setBusy(true);
      const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
      if (error) {
        setBusy(false);
        return setErrors({ form: authMessage(error) });
      }
      if (forAdmin) {
        // The database decides: the account must also be registered as admin.
        const check = await supabase.rpc("is_mentoo_admin");
        if (check.error || check.data !== true || !isAdminEmail(data.user.email)) {
          await supabase.auth.signOut();
          clearAdminLogin();
          setBusy(false);
          return setErrors({
            form: check.error
              ? "Akses admin belum bisa diperiksa. Jalankan sql/admin_set_boss_gmail.sql di Supabase SQL Editor."
              : ADMIN_ONLY_MESSAGE,
          });
        }
        markAdminLogin(data.user.id);
      }
      setBusy(false);
      await goAfterAuth();
      return;
    }

    // Mentor and admin accounts start with email and password only; mentee sign-up also stores profile metadata.
    const mentee = accountOnly ? null : signUpSchema.safeParse({ name, email, password, interests });
    const parsed = mentee ?? mentorAccountSchema.safeParse({ email, password });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: mentee?.success
        ? {
            emailRedirectTo: `${window.location.origin}/auth`,
            data: { name: mentee.data.name, interests: mentee.data.interests },
          }
        : {
            emailRedirectTo: `${window.location.origin}/auth?tujuan=${forAdmin ? "admin" : "mentor"}`,
          },
    });
    setBusy(false);
    if (error) return setErrors({ form: authMessage(error) });
    // An address that already has an account comes back without identities.
    if (data.user && data.user.identities?.length === 0) {
      switchMode("masuk");
      return setErrors({ form: "Email ini sudah terdaftar. Silakan masuk dengan kata sandi akunmu." });
    }
    if (data.session && data.user && mentee?.success) {
      // Browser backup when email confirm is off; trigger still owns the primary insert.
      await supabase.from("mentee_users").upsert(
        {
          id: data.user.id,
          full_name: mentee.data.name,
          email: mentee.data.email,
          interest_field: mentee.data.interests,
        },
        { onConflict: "id" },
      );
    }
    if (data.session) {
      await goAfterAuth();
      return;
    }
    // No session yet: the account must be confirmed from the email first.
    setSentTo(parsed.data.email);
  }

  return (
    <div className="mentoo" style={{ "--b": portal.color, "--bl": portal.light } as CSSProperties}>
      <div className="mob">
        <Brand />
        <div className="pt-strip" role="note">
          <div className="pt-ic">
            <Icon name={portal.icon} />
          </div>
          <div>
            <b>
              {mode === "masuk" ? "Masuk" : "Daftar"} sebagai {portal.label}
            </b>
            <span>{portal.desc}</span>
          </div>
        </div>
        {forMentee && existingEmail ? (
          <div className="card of pt-card" role="status">
            <h3 style={{ fontSize: 20 }}>Sudah masuk</h3>
            <p className="m" style={{ margin: "4px 0 18px" }}>
              Kamu sedang masuk sebagai <b style={{ color: "var(--t)" }}>{existingEmail}</b>. Lanjutkan ke
              portal mentee, atau keluar dulu untuk masuk dengan akun lain.
            </p>
            <button className="btn" type="button" style={{ width: "100%" }} disabled={busy} onClick={() => void goAfterAuth()}>
              {next?.startsWith("/mentee/beli-coin")
                ? "Lanjutkan ke Pembayaran Coin"
                : "Lanjutkan ke Portal Mentee"}
            </button>
            <button
              className="btn out"
              type="button"
              style={{ width: "100%", marginTop: 10 }}
              disabled={busy}
              onClick={() => void switchAccount()}
            >
              {busy ? "Keluar..." : "Keluar & Masuk Akun Lain"}
            </button>
          </div>
        ) : sentTo ? (
          <div className="card of" role="status">
            <h3 style={{ fontSize: 20 }}>Cek Email Kamu</h3>
            <p className="m" style={{ margin: "4px 0 18px" }}>
              Kami mengirim tautan konfirmasi ke <b style={{ color: "var(--t)" }}>{sentTo}</b>. Buka
              tautan itu, lalu masuk dengan email dan kata sandimu.
            </p>
            <button className="btn" type="button" style={{ width: "100%" }} onClick={() => switchMode("masuk")}>
              Ke halaman Masuk
            </button>
          </div>
        ) : (
          <form className="card of pt-card" onSubmit={submit} noValidate>
            {!forAdmin && (
            <div className="tabs" role="group" aria-label="Pilih masuk atau daftar">
              <button
                type="button"
                className={mode === "masuk" ? "on" : ""}
                aria-pressed={mode === "masuk"}
                onClick={() => switchMode("masuk")}
              >
                Masuk
              </button>
              <button
                type="button"
                className={mode === "daftar" ? "on" : ""}
                aria-pressed={mode === "daftar"}
                onClick={() => switchMode("daftar")}
              >
                Daftar
              </button>
            </div>
            )}
            <h3 style={{ fontSize: 20 }}>
              {mode === "masuk"
                ? `Masuk ke Akun ${portal.label}`
                : forMentor
                  ? "Buat Akun Mentor"
                  : forAdmin
                    ? "Buat Akun Admin"
                    : "Buat Akun Mentee"}
            </h3>
            <p className="m" style={{ margin: "4px 0 4px" }}>
              {mode === "masuk"
                ? forAdmin
                  ? "Portal ini hanya untuk akun admin. Masuk dengan akun admin setiap kali membuka portal."
                  : "Gunakan email dan kata sandi yang sudah terdaftar."
                : forMentor
                  ? "Buat akun terlebih dahulu, lalu lengkapi formulir pengajuan mentor."
                  : forAdmin
                    ? "Buat akun admin untuk membuka dashboard Mentoo."
                    : "Isi data berikut untuk mulai mencari mentor."}
            </p>

            {mode === "daftar" && !accountOnly && (
              <>
                <label className="b sm" htmlFor="auth-name">
                  Nama
                </label>
                <input
                  id="auth-name"
                  className="fi"
                  value={name}
                  maxLength={100}
                  autoComplete="name"
                  placeholder="Nama lengkap"
                  aria-invalid={errors["name"] ? true : undefined}
                  onChange={(e) => setName(e.target.value)}
                />
                {errors["name"] && <div className="er">{errors["name"]}</div>}
              </>
            )}

            <label className="b sm" htmlFor="auth-email">
              Email
            </label>
            <input
              id="auth-email"
              className="fi"
              type="email"
              value={email}
              maxLength={255}
              autoComplete="email"
              placeholder="nama@email.com"
              aria-invalid={errors["email"] ? true : undefined}
              onChange={(e) => setEmail(e.target.value)}
            />
            {errors["email"] && <div className="er">{errors["email"]}</div>}

            <label className="b sm" htmlFor="auth-password">
              Kata Sandi
            </label>
            <div className="pw">
              <input
                id="auth-password"
                className="fi"
                type={showPw ? "text" : "password"}
                value={password}
                maxLength={72}
                autoComplete={mode === "masuk" ? "current-password" : "new-password"}
                placeholder={mode === "masuk" ? "Kata sandi" : `Minimal ${MIN_PASSWORD} karakter`}
                aria-invalid={errors["password"] ? true : undefined}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                aria-label={showPw ? "Sembunyikan kata sandi" : "Lihat kata sandi"}
                aria-pressed={showPw}
                onClick={() => setShowPw((v) => !v)}
              >
                <Icon name={showPw ? "eyeoff" : "eye"} />
              </button>
            </div>
            {errors["password"] && <div className="er">{errors["password"]}</div>}

            {mode === "daftar" && !accountOnly && (
              <InterestPicker
                value={interests}
                error={errors["interests"]}
                onChange={(next) => {
                  setInterests(next);
                  setErrors(({ interests: _stale, ...rest }) => rest);
                }}
              />
            )}

            {errors["form"] && (
              <div className="er" role="alert">
                {errors["form"]}
              </div>
            )}

            <button className="btn" type="submit" disabled={busy} style={{ width: "100%", marginTop: 18 }}>
              {busy
                ? "Memproses..."
                : mode === "masuk"
                  ? `Masuk sebagai ${portal.label}`
                  : `Daftar sebagai ${portal.label}`}
            </button>
            {!forAdmin && (
            <p className="m sm" style={{ textAlign: "center", marginTop: 14 }}>
              {mode === "masuk" ? "Belum punya akun? " : "Sudah punya akun? "}
              <a
                role="button"
                tabIndex={0}
                style={{ color: "var(--b)", fontWeight: 600 }}
                onClick={() => switchMode(mode === "masuk" ? "daftar" : "masuk")}
                onKeyDown={(e) => {
                  if (e.key === "Enter") switchMode(mode === "masuk" ? "daftar" : "masuk");
                }}
              >
                {mode === "masuk" ? "Daftar" : "Masuk"}
              </a>
            </p>
            )}
          </form>
        )}
        <p className="m sm" style={{ textAlign: "center", marginTop: 14 }}>
          <Link to="/">← Kembali ke halaman utama</Link>
        </p>
      </div>
    </div>
  );
}
