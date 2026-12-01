import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState, type FormEvent } from "react";

import {
  MentorFieldInputs,
  MentorShell,
  mentorQueryKey,
  uploadCv,
  useMentor,
  type MentorFields,
} from "@/components/mentoo/mentor";
import { Avatar, Icon, Verified, pageHead, type IconName } from "@/components/mentoo/ui";
import { supabase } from "@/integrations/supabase/client";
import { fieldErrors } from "@/lib/mentee-profile";
import { CV_BUCKET, cvError, mentorFormSchema } from "@/lib/mentor-profile";

export const Route = createFileRoute("/_authenticated/mentor/profil")({
  head: () => pageHead("Profil Mentor – Mentoo", "Lihat, edit, dan kelola data profil mentor Anda."),
  component: Profil,
});

const statusLabel: Record<string, string> = {
  pending: "Menunggu Verifikasi",
  verified: "Terverifikasi",
  rejected: "Belum Disetujui",
};
// No chats or ratings are recorded yet, so a new mentor starts from zero.
const stats: [IconName, string, string, string][] = [
  ["star", "0.0", "Rating", "#f97316"],
  ["users", "0", "Mentee", "#0b6fe8"],
  ["chat", "0", "Chat", "#16a34a"],
];

function Profil() {
  const mentor = useMentor();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: mentorQueryKey(mentor.id) });
  const fileInput = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState<MentorFields>(mentor);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const verified = mentor.status === "verified";

  async function save(e: FormEvent) {
    e.preventDefault();
    const parsed = mentorFormSchema.safeParse(values);
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    setBusy(true);
    const { error } = await supabase.from("mentors").update(parsed.data).eq("id", mentor.id);
    setBusy(false);
    if (error) return setErrors({ form: "Perubahan belum tersimpan. Periksa koneksi lalu coba lagi." });
    setEditing(false);
    setNotice("Profil diperbarui.");
    await refresh();
  }

  async function replaceCv(file: File | undefined) {
    if (!file) return;
    setNotice("");
    const problem = cvError(file);
    if (problem) return setErrors({ cv: problem });
    setErrors({});
    setBusy(true);
    const upload = await uploadCv(mentor.id, file);
    const saved = upload.error
      ? upload
      : await supabase.from("mentors").update({ cv_file_name: file.name.slice(-255) }).eq("id", mentor.id);
    setBusy(false);
    if (saved.error) return setErrors({ cv: "CV belum terunggah. Periksa koneksi lalu coba lagi." });
    setNotice("CV diperbarui.");
    await refresh();
  }

  async function remove() {
    if (!window.confirm("Hapus profil mentor beserta data chatbot Anda? Tindakan ini tidak bisa dibatalkan.")) return;
    setBusy(true);
    const { error } = await supabase.from("mentors").delete().eq("id", mentor.id);
    if (error) {
      setBusy(false);
      return setErrors({ form: "Profil belum terhapus. Periksa koneksi lalu coba lagi." });
    }
    await supabase.storage.from(CV_BUCKET).remove([mentor.cv_path]);
    queryClient.removeQueries({ queryKey: ["mentor-chatbot", mentor.id] });
    queryClient.removeQueries({ queryKey: ["mentor-knowledge", mentor.id] });
    await refresh();
  }

  const rows: [IconName, string, string][] = [
    ["user", "Nama Lengkap", mentor.name],
    ["mail", "Email", mentor.email],
    ["ph", "Telepon", mentor.phone],
    ["file", "Curriculum Vitae", mentor.cv_file_name],
    ["ck2", "Status Verifikasi", statusLabel[mentor.status] ?? mentor.status],
  ];

  return (
    <MentorShell on="/mentor/profil">
      <h3 className="pt" style={{ fontSize: 26 }}>
        Profil Mentor
      </h3>
      <p className="pd">Lihat, edit, dan kelola data profil mentor AI Anda</p>
      <div
        className="card"
        style={{
          overflow: "hidden",
          borderTop: "5px solid",
          borderImage: "linear-gradient(90deg,#0b6fe8,#f97316) 1",
          textAlign: "center",
          padding: "24px 24px 18px",
        }}
      >
        <Avatar
          text={mentor.name.charAt(0).toUpperCase()}
          style={{ width: 90, height: 90, margin: "0 auto 12px", border: "3px solid #cfe0f8", fontSize: 32 }}
        />
        <div className="row" style={{ justifyContent: "center", gap: 8, flexWrap: "wrap" }}>
          <b style={{ fontSize: 20 }}>{mentor.name}</b>
          {verified && <Verified />}
          <span className={`tag ${verified ? "g" : "w"}`}>{verified ? "Aktif" : statusLabel[mentor.status]}</span>
        </div>
        <div className="m" style={{ marginTop: 12 }}>
          <Icon name="bld" /> {mentor.university}
        </div>
        <div className="g3" style={{ borderTop: "1px solid var(--l)", marginTop: 18, paddingTop: 16, gap: 0, gridTemplateColumns: "repeat(3,1fr)" }}>
          {stats.map(([icon, value, label, color]) => (
            <div style={{ color }} key={label}>
              <Icon name={icon} />
              <b style={{ display: "block", color: "var(--t)", fontSize: 18 }}>{value}</b>
              <span className="m sm">{label}</span>
            </div>
          ))}
        </div>
      </div>

      {editing ? (
        <form className="card of" style={{ margin: "18px 0" }} onSubmit={save} noValidate>
          <b>Edit Profil</b>
          <MentorFieldInputs values={values} errors={errors} onChange={setValues} />
          {errors["form"] && (
            <div className="er" role="alert">
              {errors["form"]}
            </div>
          )}
          <div className="row" style={{ marginTop: 18 }}>
            <button className="btn" type="submit" disabled={busy} style={{ flex: 1 }}>
              {busy ? "Menyimpan..." : "Simpan Perubahan"}
            </button>
            <button
              className="btn out"
              type="button"
              onClick={() => {
                setEditing(false);
                setErrors({});
              }}
            >
              Batal
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="card" style={{ padding: 20, margin: "18px 0" }}>
            <b>Informasi Akun</b>
            {rows.map(([icon, label, value]) => (
              <div className="row" style={{ marginTop: 14 }} key={label}>
                <div className="ic" style={{ background: "#f1f3f5", color: "var(--m)", margin: 0, flex: "none" }}>
                  <Icon name={icon} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="m sm">{label}</div>
                  <b style={{ overflowWrap: "anywhere" }}>{value}</b>
                </div>
                {icon === "file" && (
                  <button className="btn out sm" type="button" disabled={busy} onClick={() => fileInput.current?.click()}>
                    <Icon name="up" /> Ganti CV
                  </button>
                )}
              </div>
            ))}
            <input
              ref={fileInput}
              type="file"
              accept="application/pdf,.pdf"
              aria-label="Berkas CV baru (PDF, maksimal 10 MB)"
              hidden
              onChange={(e) => {
                void replaceCv(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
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
            {notice && (
              <div className="sm" role="status" style={{ color: "var(--g)", marginTop: 10 }}>
                ✓ {notice}
              </div>
            )}
          </div>
          <div className="row">
            <button
              className="btn"
              type="button"
              style={{ flex: 1 }}
              onClick={() => {
                setValues(mentor);
                setNotice("");
                setErrors({});
                setEditing(true);
              }}
            >
              <Icon name="edit" /> Edit Profil
            </button>
            <button className="btn red" type="button" disabled={busy} onClick={() => void remove()}>
              <Icon name="trash" /> Hapus
            </button>
          </div>
        </>
      )}
    </MentorShell>
  );
}
