import { createContext, useContext, useState, type FormEvent } from "react";

import { supabase } from "@/integrations/supabase/browser-client";
import {
  MIN_INTERESTS,
  fieldErrors,
  interestGroups,
  menteeProfileSchema,
  type MenteeProfile,
} from "@/lib/mentee-profile";

const MenteeProfileContext = createContext<MenteeProfile | null>(null);

export const MenteeProfileProvider = MenteeProfileContext.Provider;

export function useMenteeProfile(): MenteeProfile {
  const profile = useContext(MenteeProfileContext);
  if (!profile) throw new Error("useMenteeProfile must be used inside the signed-in layout");
  return profile;
}

export function InterestPicker({
  value,
  onChange,
  error,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  error?: string | undefined;
}) {
  return (
    <>
      <div className="row sp" style={{ marginTop: 16 }}>
        <span className="b sm">Minat Bidang</span>
        <span className="m sm">
          {value.length} dipilih · minimal {MIN_INTERESTS}
        </span>
      </div>
      {interestGroups.map((g) => (
        <fieldset className="fg" key={g.category}>
          <legend className="m sm b">{g.category}</legend>
          <div className="chips">
            {g.items.map((item) => {
              const on = value.includes(item);
              return (
                <button
                  type="button"
                  key={item}
                  className={`chip ${on ? "on" : ""}`}
                  aria-pressed={on}
                  onClick={() => onChange(on ? value.filter((i) => i !== item) : [...value, item])}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
      {error && <div className="er">{error}</div>}
    </>
  );
}

export function Brand() {
  return (
    <div className="brand">
      <img
        src="/mentoo-logo.png"
        alt=""
        width={36}
        height={36}
        className="brand-mark"
      />
      <div className="brand-copy">
        <b>Mentoo</b>
        <span>Connect · Grow · Succeed</span>
      </div>
    </div>
  );
}

// Shown to a signed-in user whose saved data is missing a name or has fewer than 2 interests.
export function CompleteProfileForm({
  userId,
  email,
  initialName,
  initialInterests,
  onDone,
}: {
  userId: string;
  email: string;
  initialName: string;
  initialInterests?: string[];
  onDone: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [interests, setInterests] = useState<string[]>(initialInterests ?? []);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = menteeProfileSchema.safeParse({ name, email, interests });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setSaving(true);
    const { error } = await supabase.from("mentee_users").upsert(
      {
        id: userId,
        full_name: parsed.data.name,
        email: parsed.data.email,
        interest_field: parsed.data.interests,
      },
      { onConflict: "id" },
    );
    if (!error) {
      // Keep Auth metadata aligned so reloads / email-confirm recover the same answers.
      await supabase.auth.updateUser({
        data: { name: parsed.data.name, interests: parsed.data.interests },
      });
    }
    setSaving(false);
    if (error) {
      setErrors({
        form: error.message
          ? `Data belum tersimpan: ${error.message}`
          : "Data belum tersimpan. Periksa koneksi lalu coba lagi.",
      });
      return;
    }
    onDone();
  }

  return (
    <div className="mentoo">
      <div className="mob">
        <Brand />
        <form className="card of" onSubmit={submit} noValidate>
          <h3 style={{ fontSize: 20 }}>Lengkapi Data Kamu</h3>
          <p className="m" style={{ margin: "4px 0 18px" }}>
            Isi data berikut sebelum mulai mencari mentor.
          </p>
          <label className="b sm" htmlFor="profile-name">
            Nama
          </label>
          <input
            id="profile-name"
            className="fi"
            value={name}
            maxLength={100}
            autoComplete="name"
            placeholder="Nama lengkap"
            aria-invalid={errors["name"] ? true : undefined}
            onChange={(e) => setName(e.target.value)}
          />
          {errors["name"] && <div className="er">{errors["name"]}</div>}
          <InterestPicker
            value={interests}
            error={errors["interests"]}
            onChange={(next) => {
              setInterests(next);
              setErrors(({ interests: _stale, ...rest }) => rest);
            }}
          />
          {errors["form"] && (
            <div className="er" role="alert">
              {errors["form"]}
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
