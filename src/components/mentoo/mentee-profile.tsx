import { createContext, useContext, useState, type FormEvent } from "react";

import { supabase } from "@/integrations/supabase/client";
import {
  MIN_INTERESTS,
  interestGroups,
  menteeProfileSchema,
  storeProfile,
  type MenteeProfile,
} from "@/lib/mentee-profile";

const MenteeProfileContext = createContext<MenteeProfile | null>(null);

export const MenteeProfileProvider = MenteeProfileContext.Provider;

export function useMenteeProfile(): MenteeProfile {
  const profile = useContext(MenteeProfileContext);
  if (!profile) throw new Error("useMenteeProfile must be used inside the mentee layout");
  return profile;
}

type Errors = Partial<Record<"name" | "email" | "interests" | "form", string>>;

export function MenteeForm({ onDone }: { onDone: (profile: MenteeProfile) => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [interests, setInterests] = useState<string[]>([]);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  function toggle(item: string) {
    setInterests((cur) => (cur.includes(item) ? cur.filter((i) => i !== item) : [...cur, item]));
    // The "pick at least 2" message goes away as soon as the selection changes.
    setErrors(({ interests: _stale, ...rest }) => rest);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = menteeProfileSchema.safeParse({ name, email, interests });
    if (!parsed.success) {
      const next: Errors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if ((key === "name" || key === "email" || key === "interests") && !next[key]) {
          next[key] = issue.message;
        }
      }
      setErrors(next);
      return;
    }
    setErrors({});
    setSaving(true);
    const { error } = await supabase.from("mentees").insert(parsed.data);
    setSaving(false);
    if (error) {
      setErrors({ form: "Data belum tersimpan. Periksa koneksi lalu coba lagi." });
      return;
    }
    storeProfile(parsed.data);
    onDone(parsed.data);
  }

  return (
    <div className="mentoo">
      <div className="mob">
        <div className="brand">
          <b>Mentoo</b>
          <span className="m sm">Connect · Grow · Succeed</span>
        </div>
        <form className="card of" onSubmit={submit} noValidate>
          <h3 style={{ fontSize: 20 }}>Lengkapi Data Kamu</h3>
          <p className="m" style={{ margin: "4px 0 18px" }}>
            Isi data berikut sebelum mulai mencari mentor.
          </p>

          <label className="b sm" htmlFor="mentee-name">
            Nama
          </label>
          <input
            id="mentee-name"
            className="fi"
            value={name}
            maxLength={100}
            autoComplete="name"
            placeholder="Nama lengkap"
            aria-invalid={errors.name ? true : undefined}
            onChange={(e) => setName(e.target.value)}
          />
          {errors.name && <div className="er">{errors.name}</div>}

          <label className="b sm" htmlFor="mentee-email">
            Email
          </label>
          <input
            id="mentee-email"
            className="fi"
            type="email"
            value={email}
            maxLength={255}
            autoComplete="email"
            placeholder="nama@email.com"
            aria-invalid={errors.email ? true : undefined}
            onChange={(e) => setEmail(e.target.value)}
          />
          {errors.email && <div className="er">{errors.email}</div>}

          <div className="row sp" style={{ marginTop: 16 }}>
            <span className="b sm">Minat Bidang</span>
            <span className="m sm">
              {interests.length} dipilih · minimal {MIN_INTERESTS}
            </span>
          </div>
          {interestGroups.map((g) => (
            <fieldset className="fg" key={g.category}>
              <legend className="m sm b">{g.category}</legend>
              <div className="chips">
                {g.items.map((item) => (
                  <button
                    type="button"
                    key={item}
                    className={`chip ${interests.includes(item) ? "on" : ""}`}
                    aria-pressed={interests.includes(item)}
                    onClick={() => toggle(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </fieldset>
          ))}
          {errors.interests && <div className="er">{errors.interests}</div>}
          {errors.form && (
            <div className="er" role="alert">
              {errors.form}
            </div>
          )}

          <button className="btn" type="submit" disabled={saving} style={{ width: "100%", marginTop: 18 }}>
            {saving ? "Menyimpan..." : "Simpan & Lanjutkan"}
          </button>
        </form>
      </div>
    </div>
  );
}
