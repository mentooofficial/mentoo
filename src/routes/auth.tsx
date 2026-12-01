import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";

import { Brand, InterestPicker } from "@/components/mentoo/mentee-profile";
import { pageHead } from "@/components/mentoo/ui";
import { supabase } from "@/integrations/supabase/client";
import { MIN_PASSWORD, fieldErrors, signInSchema, signUpSchema } from "@/lib/mentee-profile";
import { mentorAccountSchema } from "@/lib/mentor-profile";

export const Route = createFileRoute("/auth")({
  // `tujuan=mentor` marks someone on their way to the mentor portal.
  validateSearch: (search: Record<string, unknown>): { tujuan?: "mentor" } =>
    search["tujuan"] === "mentor" ? { tujuan: "mentor" } : {},
  head: () =>
    pageHead("Masuk atau Daftar – Mentoo", "Masuk ke akun Mentoo atau daftar sebagai mentee maupun mentor."),
  component: AuthPage,
});

type Mode = "masuk" | "daftar";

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
  const forMentor = Route.useSearch().tujuan === "mentor";
  const home = forMentor ? "/mentor" : "/mentee";
  const [mode, setMode] = useState<Mode>("masuk");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [interests, setInterests] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  // Someone who is already signed in (or just came back from the confirmation email) goes straight in.
  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (active && data.session) void navigate({ to: home, replace: true });
    });
    return () => {
      active = false;
    };
  }, [navigate, home]);

  function switchMode(next: Mode) {
    setMode(next);
    setErrors({});
    setSentTo(null);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (mode === "masuk") {
      const parsed = signInSchema.safeParse({ email, password });
      if (!parsed.success) return setErrors(fieldErrors(parsed.error));
      setErrors({});
      setBusy(true);
      const { error } = await supabase.auth.signInWithPassword(parsed.data);
      setBusy(false);
      if (error) return setErrors({ form: authMessage(error) });
      await navigate({ to: home, replace: true });
      return;
    }

    // A mentor account starts with email and password only; the application form follows after sign-in.
    const mentee = forMentor ? null : signUpSchema.safeParse({ name, email, password, interests });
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
        : { emailRedirectTo: `${window.location.origin}/auth?tujuan=mentor` },
    });
    setBusy(false);
    if (error) return setErrors({ form: authMessage(error) });
    // An address that already has an account comes back without identities.
    if (data.user && data.user.identities?.length === 0) {
      return setErrors({ form: "Email ini sudah terdaftar. Silakan masuk." });
    }
    if (data.session) {
      await navigate({ to: home, replace: true });
      return;
    }
    // No session yet: the account must be confirmed from the email first.
    setSentTo(parsed.data.email);
  }

  return (
    <div className="mentoo">
      <div className="mob">
        <Brand />
        {sentTo ? (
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
          <form className="card of" onSubmit={submit} noValidate>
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
            <h3 style={{ fontSize: 20 }}>{mode === "masuk" ? "Masuk ke Akun Kamu" : forMentor ? "Buat Akun Mentor" : "Buat Akun Mentee"}</h3>
            <p className="m" style={{ margin: "4px 0 4px" }}>
              {mode === "masuk"
                ? "Gunakan email dan kata sandi yang sudah terdaftar."
                : forMentor
                  ? "Buat akun terlebih dahulu, lalu lengkapi formulir pengajuan mentor."
                  : "Isi data berikut untuk mulai mencari mentor."}
            </p>

            {mode === "daftar" && !forMentor && (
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
            <input
              id="auth-password"
              className="fi"
              type="password"
              value={password}
              maxLength={72}
              autoComplete={mode === "masuk" ? "current-password" : "new-password"}
              placeholder={mode === "masuk" ? "Kata sandi" : `Minimal ${MIN_PASSWORD} karakter`}
              aria-invalid={errors["password"] ? true : undefined}
              onChange={(e) => setPassword(e.target.value)}
            />
            {errors["password"] && <div className="er">{errors["password"]}</div>}

            {mode === "daftar" && !forMentor && (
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
              {busy ? "Memproses..." : mode === "masuk" ? "Masuk" : "Daftar"}
            </button>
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
          </form>
        )}
        <p className="m sm" style={{ textAlign: "center", marginTop: 14 }}>
          <Link to="/">← Kembali ke halaman utama</Link>
        </p>
      </div>
    </div>
  );
}
