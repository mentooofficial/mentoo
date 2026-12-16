import { Link } from "@tanstack/react-router";
import { createContext, useContext, useState, type FormEvent, type ReactNode } from "react";

import { Brand } from "@/components/mentoo/mentee-profile";
import { PortalExit } from "@/components/mentoo/portal-exit";
import { Icon, MentooLogo } from "@/components/mentoo/ui";
import { UniversityPicker } from "@/components/mentoo/university-picker";
import { supabase } from "@/integrations/supabase/browser-client";
import type { Tables } from "@/integrations/supabase/types";
import { fieldErrors } from "@/lib/mentee-profile";
import { CV_BUCKET, cvError, cvPath, mentorFormSchema } from "@/lib/mentor-profile";
import {
  MENTOR_PRIVACY_SECTIONS,
  MENTOR_PRIVACY_TITLE,
  MENTOR_PRIVACY_VERSION,
  hasAcceptedMentorPrivacy,
} from "@/lib/mentor-privacy";

export type MentorBot = Tables<"mentor_bots">;
export type MentorUser = Tables<"mentor_users">;
export type Mentor = MentorUser & { bot: MentorBot | null };

export const mentorQueryKey = (userId: string) => ["mentor", userId];

const MentorContext = createContext<Mentor | null>(null);

export const MentorProvider = MentorContext.Provider;

export function useMentor(): Mentor {
  const mentor = useContext(MentorContext);
  if (!mentor) throw new Error("useMentor must be used inside the mentor layout");
  return mentor;
}

// Stores the PDF in the mentor's own folder, replacing any earlier CV.
export async function uploadCv(userId: string, file: File) {
  return supabase.storage
    .from(CV_BUCKET)
    .upload(cvPath(userId), file, { upsert: true, contentType: "application/pdf" });
}

export function cvLabel(cvUrl: string | null): string {
  if (!cvUrl) return "Belum diunggah";
  const parts = cvUrl.split("/");
  return parts[parts.length - 1] || cvUrl;
}

export type MentorFields = { full_name: string; email: string; phone: string; institution: string };

export function MentorFieldInputs({
  values,
  errors,
  onChange,
}: {
  values: MentorFields;
  errors: Record<string, string>;
  onChange: (next: MentorFields) => void;
}) {
  const fields = [
    ["full_name", "Nama Lengkap", "text", "name", "Nama lengkap beserta gelar", 100],
    ["email", "Email", "email", "email", "nama@email.com", 255],
    ["phone", "No. Telepon", "tel", "tel", "08123456789", 20],
    [
      "institution",
      "Afiliasi Perguruan Tinggi",
      "text",
      "organization",
      "Contoh: Institut Teknologi Sepuluh Nopember",
      150,
    ],
  ] as const;
  return (
    <>
      {fields.map(([key, label, type, autoComplete, placeholder, max]) => (
        <div key={key}>
          <label className="b sm" htmlFor={`mentor-${key}`}>
            {label}
          </label>
          {key === "institution" ? (
            <UniversityPicker
              id={`mentor-${key}`}
              value={values[key]}
              maxLength={max}
              placeholder={placeholder}
              error={errors[key]}
              onChange={(next) => onChange({ ...values, institution: next })}
            />
          ) : (
            <input
              id={`mentor-${key}`}
              className="fi"
              type={type}
              value={values[key]}
              maxLength={max}
              autoComplete={autoComplete}
              placeholder={placeholder}
              aria-invalid={errors[key] ? true : undefined}
              onChange={(e) => onChange({ ...values, [key]: e.target.value })}
            />
          )}
          {errors[key] && <div className="er">{errors[key]}</div>}
        </div>
      ))}
    </>
  );
}

// First screen of the mentor portal: the application form with the CV upload.
export function MentorOnboarding({
  userId,
  email,
  onDone,
}: {
  userId: string;
  email: string;
  onDone: () => void;
}) {
  const [values, setValues] = useState<MentorFields>({
    full_name: "",
    email,
    phone: "",
    institution: "",
  });
  const [cv, setCv] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = mentorFormSchema.safeParse(values);
    const next = parsed.success ? {} : fieldErrors(parsed.error);
    const cvProblem = cvError(cv);
    if (cvProblem) next["cv"] = cvProblem;
    if (!parsed.success || !cv || cvProblem) return setErrors(next);
    setErrors({});
    setSaving(true);
    const upload = await uploadCv(userId, cv);
    if (upload.error) {
      setSaving(false);
      return setErrors({ cv: "CV belum terunggah. Pastikan berkas PDF maksimal 10 MB, lalu coba lagi." });
    }
    const path = cvPath(userId);
    const { error: userError } = await supabase.from("mentor_users").insert({
      id: userId,
      full_name: parsed.data.full_name,
      email: parsed.data.email,
      phone: parsed.data.phone,
      specialist: [],
      cv_url: path,
    });
    if (userError) {
      setSaving(false);
      return setErrors({ form: "Data belum tersimpan. Periksa koneksi lalu coba lagi." });
    }
    const { error: botError } = await supabase.from("mentor_bots").insert({
      mentor_user_id: userId,
      name: parsed.data.full_name,
      institution: parsed.data.institution,
      specialist: [],
      prompt: "",
      personality: "",
      is_active: false,
      verified: false,
    });
    setSaving(false);
    if (botError) {
      return setErrors({
        form: "Profil mentor tersimpan, tetapi Mentor AI belum dibuat. Hubungi admin Mentoo setelah verifikasi.",
      });
    }
    onDone();
  }

  return (
    <div className="mentoo">
      <div className="mob">
        <Brand />
        <form className="card of" onSubmit={submit} noValidate>
          <h3 style={{ fontSize: 20 }}>Pengajuan Profil Mentor</h3>
          <p className="m" style={{ margin: "4px 0 4px" }}>
            Lengkapi data berikut untuk mengajukan diri sebagai mentor di Mentoo.
          </p>
          <MentorFieldInputs values={values} errors={errors} onChange={setValues} />
          <label className="b sm" htmlFor="mentor-cv">
            Curriculum Vitae (CV)
          </label>
          <input
            id="mentor-cv"
            className="fi"
            type="file"
            accept="application/pdf,.pdf"
            aria-invalid={errors["cv"] ? true : undefined}
            aria-describedby="mentor-cv-hint"
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              setCv(file);
              const problem = file ? cvError(file) : null;
              setErrors(({ cv: _stale, ...rest }) => (problem ? { ...rest, cv: problem } : rest));
            }}
          />
          <div className="m sm" id="mentor-cv-hint" style={{ marginTop: 6 }}>
            Format PDF, ukuran maksimal 10 MB.
          </div>
          {errors["cv"] && (
            <div className="er" role="alert">
              {errors["cv"]}
            </div>
          )}
          {errors["form"] && (
            <div className="er" role="alert">
              {errors["form"]}
            </div>
          )}
          <button className="btn" type="submit" disabled={saving} style={{ width: "100%", marginTop: 18 }}>
            {saving ? "Mengirim..." : "Kirim Pengajuan"}
          </button>
        </form>
        <p className="m sm" style={{ textAlign: "center", marginTop: 14 }}>
          Masuk sebagai {email}
        </p>
        <PortalExit layout="block" tujuan="mentor" />
      </div>
    </div>
  );
}

/** True when admin has approved the mentor and the bot may be used. */
export function isMentorVerified(mentor: Mentor): boolean {
  return mentor.status === "active" && mentor.bot?.verified === true;
}

export { hasAcceptedMentorPrivacy };

/** Waiting screen while admin reviews the application. */
export function MentorPendingVerification({ mentor }: { mentor: Mentor }) {
  return (
    <div className="mentoo">
      <div className="mob">
        <Brand />
        <div className="card of" style={{ padding: 22 }}>
          <h3 style={{ fontSize: 20 }}>Menunggu Verifikasi Admin</h3>
          <p className="m" style={{ margin: "8px 0 14px" }}>
            Halo <b style={{ color: "var(--t)" }}>{mentor.full_name}</b>. Pengajuan Mentor-Twin kamu sudah
            masuk. Setelah admin menyetujui, kamu akan diminta menyetujui kebijakan privasi sebelum Twin
            Vault dan Profil dibuka.
          </p>
          <div
            className="row sp"
            style={{
              padding: 12,
              borderRadius: 12,
              background: "#fff7ed",
              border: "1px solid #fed7aa",
              marginBottom: 14,
            }}
          >
            <span className="sm m">Status</span>
            <b className="sm" style={{ color: "#9a3412" }}>
              Menunggu Verifikasi
            </b>
          </div>
          <p className="m sm" style={{ marginBottom: 0 }}>
            Langkah berikutnya setelah disetujui: setujui kebijakan privasi (langkah 2).
          </p>
        </div>
        <PortalExit layout="block" tujuan="mentor" />
      </div>
    </div>
  );
}

/** Step 2 after admin approval: agree to privacy policy before portal access. */
export function MentorPrivacyAgreement({
  mentor,
  onDone,
}: {
  mentor: Mentor;
  onDone: () => void;
}) {
  const [privacyOk, setPrivacyOk] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!privacyOk) {
      setError("Centang persetujuan kebijakan privasi untuk melanjutkan.");
      return;
    }
    setError("");
    setSaving(true);
    const { error: rpcError } = await supabase.rpc("mentor_accept_privacy", {
      p_version: MENTOR_PRIVACY_VERSION,
    });
    setSaving(false);
    if (rpcError) {
      const msg = rpcError.message || "";
      if (/mentor_accept_privacy|PGRST20|Could not find|schema cache|does not exist/i.test(msg)) {
        setError("Fungsi belum aktif di database. Jalankan sql/mentor_access_and_revenue.sql di Supabase.");
        return;
      }
      if (/not_verified/i.test(msg)) {
        setError("Akun belum diverifikasi admin.");
        return;
      }
      setError(msg || "Persetujuan belum tersimpan. Coba lagi.");
      return;
    }
    onDone();
  }

  return (
    <div className="mentoo">
      <div className="mob">
        <Brand />
        <form className="card of" onSubmit={submit} noValidate>
          <div className="m sm" style={{ marginBottom: 6 }}>
            Langkah 2 dari 2 · Setelah verifikasi admin
          </div>
          <h3 style={{ fontSize: 20 }}>Setujui Kebijakan Privasi</h3>
          <p className="m" style={{ margin: "4px 0 12px" }}>
            Halo <b style={{ color: "var(--t)" }}>{mentor.full_name}</b>. Profilmu sudah disetujui. Setujui
            kebijakan berikut untuk mengaktifkan Twin Vault dan Mentor-Twin.
          </p>
          <div className="card" style={{ padding: 14, background: "#f8fafc", border: "1px solid var(--l)" }}>
            <b className="sm" style={{ display: "block", marginBottom: 8 }}>
              {MENTOR_PRIVACY_TITLE}
            </b>
            <div
              style={{ maxHeight: 220, overflow: "auto", fontSize: 12, color: "var(--m)", lineHeight: 1.45 }}
              tabIndex={0}
            >
              {MENTOR_PRIVACY_SECTIONS.map((s) => (
                <div key={s.heading} style={{ marginBottom: 10 }}>
                  <b style={{ color: "var(--t)", display: "block", marginBottom: 2 }}>{s.heading}</b>
                  {s.body}
                </div>
              ))}
            </div>
          </div>
          <label
            className="row sm"
            style={{ gap: 10, marginTop: 14, alignItems: "flex-start", cursor: "pointer" }}
          >
            <input
              type="checkbox"
              checked={privacyOk}
              onChange={(e) => {
                setPrivacyOk(e.target.checked);
                setError("");
              }}
              style={{ marginTop: 3 }}
              aria-invalid={error ? true : undefined}
            />
            <span>
              Saya telah membaca dan menyetujui kebijakan privasi & ketentuan mentor Mentoo (versi{" "}
              {MENTOR_PRIVACY_VERSION}).
            </span>
          </label>
          {error ? (
            <div className="er" role="alert" style={{ marginTop: 10 }}>
              {error}
            </div>
          ) : null}
          <button className="btn" type="submit" disabled={saving} style={{ width: "100%", marginTop: 18 }}>
            {saving ? "Menyimpan..." : "Setuju & Lanjutkan"}
          </button>
        </form>
        <PortalExit layout="block" tujuan="mentor" />
      </div>
    </div>
  );
}

const nav = [
  { to: "/mentor", icon: "home", label: "Insight" },
  { to: "/mentor/vault", icon: "db", label: "Twin Vault" },
  { to: "/mentor/profil", icon: "user", label: "Profil" },
] as const;

export function MentorShell({ on, children }: { on: (typeof nav)[number]["to"]; children: ReactNode }) {
  return (
    <div className="mentoo">
      <div className="shell">
        <aside className="side">
          <div className="hd">
            <MentooLogo size={28} />
            <span>Mentor Dashboard</span>
          </div>
          <nav>
            {nav.map((n) => (
              <Link key={n.to} to={n.to} className={`nv ${n.to === on ? "on" : ""}`} aria-label={n.label}>
                <Icon name={n.icon} />
                <span>{n.label}</span>
              </Link>
            ))}
          </nav>
          <div className="ft">
            <PortalExit layout="side" tujuan="mentor" />
          </div>
        </aside>
        <main className="main">
          <div className="ct">{children}</div>
        </main>
      </div>
    </div>
  );
}
