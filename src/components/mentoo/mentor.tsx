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
    });
    setSaving(false);
    if (botError) return setErrors({ form: "Profil mentor tersimpan, tetapi Mentor AI belum dibuat. Buka Twin Vault lalu coba lagi." });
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
