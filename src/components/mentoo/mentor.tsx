import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { createContext, useContext, useState, type FormEvent, type ReactNode } from "react";

import { Brand } from "@/components/mentoo/mentee-profile";
import { Icon } from "@/components/mentoo/ui";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { fieldErrors } from "@/lib/mentee-profile";
import { CV_BUCKET, cvError, cvPath, mentorFormSchema } from "@/lib/mentor-profile";

export type Mentor = Tables<"mentors">;

export const mentorQueryKey = (userId: string) => ["mentor", userId];

const MentorContext = createContext<Mentor | null>(null);

export const MentorProvider = MentorContext.Provider;

export function useMentor(): Mentor {
  const mentor = useContext(MentorContext);
  if (!mentor) throw new Error("useMentor must be used inside the mentor layout");
  return mentor;
}

export function useSignOut(tujuan?: "mentor") {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", search: tujuan ? { tujuan } : {}, replace: true });
  };
}

// Stores the PDF in the mentor's own folder, replacing any earlier CV.
export async function uploadCv(userId: string, file: File) {
  return supabase.storage
    .from(CV_BUCKET)
    .upload(cvPath(userId), file, { upsert: true, contentType: "application/pdf" });
}

export type MentorFields = { name: string; email: string; phone: string; university: string };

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
    ["name", "Nama Lengkap", "text", "name", "Nama lengkap beserta gelar", 100],
    ["email", "Email", "email", "email", "nama@email.com", 255],
    ["phone", "No. Telepon", "tel", "tel", "08123456789", 20],
    ["university", "Afiliasi Perguruan Tinggi", "text", "organization", "Contoh: Institut Teknologi Sepuluh Nopember", 150],
  ] as const;
  return (
    <>
      {fields.map(([key, label, type, autoComplete, placeholder, max]) => (
        <div key={key}>
          <label className="b sm" htmlFor={`mentor-${key}`}>
            {label}
          </label>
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
  const [values, setValues] = useState<MentorFields>({ name: "", email, phone: "", university: "" });
  const [cv, setCv] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const signOut = useSignOut("mentor");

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
    const { error } = await supabase.from("mentors").insert({
      id: userId,
      ...parsed.data,
      cv_path: cvPath(userId),
      cv_file_name: cv.name.slice(-255),
    });
    setSaving(false);
    if (error) return setErrors({ form: "Data belum tersimpan. Periksa koneksi lalu coba lagi." });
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
          Masuk sebagai {email} ·{" "}
          <a role="button" tabIndex={0} style={{ color: "var(--b)", fontWeight: 600 }} onClick={() => void signOut()}>
            Keluar
          </a>
        </p>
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
  const signOut = useSignOut("mentor");
  return (
    <div className="mentoo">
      <div className="shell">
        <aside className="side">
          <div className="hd">
            <b>Mentoo</b>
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
            <button type="button" className="nv" aria-label="Keluar" onClick={() => void signOut()}>
              <Icon name="out" />
              <span>Keluar</span>
            </button>
          </div>
        </aside>
        <main className="main">
          <div className="ct">{children}</div>
        </main>
      </div>
    </div>
  );
}

// Sample conversations from the supplied design; real chat history is not recorded yet.
export const sampleHistory = [
  ["Firdaus", 1, 2],
  ["Sierra", 1, 2],
  ["Hafizh Karim Fauzi", 1, 2],
  ["tuyul", 2, 6],
  ["nabila rifqa", 1, 2],
  ["Achmad Holil", 1, 2],
  ["andiz", 1, 0],
] as const;
