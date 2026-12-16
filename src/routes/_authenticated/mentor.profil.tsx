import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState, type FormEvent } from "react";

import {
  MentorFieldInputs,
  MentorShell,
  cvLabel,
  mentorQueryKey,
  uploadCv,
  useMentor,
  type MentorFields,
} from "@/components/mentoo/mentor";
import { PasswordChangeCard } from "@/components/mentoo/password-change";
import { Avatar, Icon, Verified, mentorDisplayName, pageHead, type IconName } from "@/components/mentoo/ui";
import { supabase } from "@/integrations/supabase/browser-client";
import { fieldErrors } from "@/lib/mentee-profile";
import { removeAllKnowledgeFiles } from "@/lib/knowledge-storage";
import { removeOldPhotos, replaceMentorPhoto } from "@/lib/mentor-photo";
import { formatCoins } from "@/lib/coins";
import { CV_BUCKET, cvError, cvPath, mentorFormSchema, photoError } from "@/lib/mentor-profile";

export const Route = createFileRoute("/_authenticated/mentor/profil")({
  head: () => pageHead("Profil Mentor – Mentoo", "Lihat, edit, dan kelola data profil mentor Anda."),
  component: Profil,
});

const statusLabel: Record<string, string> = {
  pending: "Menunggu Verifikasi",
  active: "Terverifikasi",
  inactive: "Nonaktif",
  rejected: "Belum Disetujui",
};

function Profil() {
  const mentor = useMentor();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: mentorQueryKey(mentor.id) });
  const fileInput = useRef<HTMLInputElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState<MentorFields>({
    full_name: mentor.full_name,
    email: mentor.email,
    phone: mentor.phone,
    institution: mentor.bot?.institution ?? "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const verified = mentor.status === "active" || mentor.bot?.verified === true;
  const stats: [IconName, string, string, string][] = [
    ["star", String(mentor.bot?.rating ?? 0), "Rating", "#f97316"],
    ["users", String(mentor.bot?.total_mentees ?? 0), "Mentee", "#0b6fe8"],
    ["chat", String(mentor.bot?.total_chats ?? 0), "Chat", "#16a34a"],
  ];

  async function save(e: FormEvent) {
    e.preventDefault();
    const parsed = mentorFormSchema.safeParse(values);
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    setBusy(true);
    const { error: userError } = await supabase
      .from("mentor_users")
      .update({
        full_name: parsed.data.full_name,
        email: parsed.data.email,
        phone: parsed.data.phone,
      })
      .eq("id", mentor.id);
    if (userError) {
      setBusy(false);
      return setErrors({ form: "Perubahan belum tersimpan. Periksa koneksi lalu coba lagi." });
    }
    if (mentor.bot) {
      const { error: botError } = await supabase
        .from("mentor_bots")
        .update({
          name: parsed.data.full_name,
          institution: parsed.data.institution,
        })
        .eq("id", mentor.bot.id);
      if (botError) {
        setBusy(false);
        return setErrors({ form: "Profil tersimpan, tetapi data Mentor AI belum diperbarui." });
      }
    } else {
      const { error: botError } = await supabase.from("mentor_bots").insert({
        mentor_user_id: mentor.id,
        name: parsed.data.full_name,
        institution: parsed.data.institution,
        specialist: mentor.specialist,
        prompt: "",
        personality: "",
        is_active: false,
      });
      if (botError) {
        setBusy(false);
        return setErrors({ form: "Profil tersimpan, tetapi Mentor AI belum dibuat." });
      }
    }
    setBusy(false);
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
      : await supabase.from("mentor_users").update({ cv_url: cvPath(mentor.id) }).eq("id", mentor.id);
    setBusy(false);
    if (saved.error) return setErrors({ cv: "CV belum terunggah. Periksa koneksi lalu coba lagi." });
    setNotice("CV diperbarui.");
    await refresh();
  }

  async function replacePhoto(file: File | undefined) {
    if (!file) return;
    setNotice("");
    if (!mentor.bot) return setErrors({ photo: "Simpan profil dulu agar Mentor AI terbentuk, lalu unggah foto." });
    const problem = photoError(file);
    if (problem) return setErrors({ photo: problem });
    setErrors({});
    setBusy(true);
    try {
      await replaceMentorPhoto(mentor.id, mentor.bot.id, file);
      setNotice("Foto profil diperbarui.");
      await refresh();
    } catch {
      setErrors({ photo: "Foto belum terunggah. Periksa koneksi lalu coba lagi." });
    }
    setBusy(false);
  }

  async function remove() {
    if (!window.confirm("Hapus profil mentor beserta data chatbot Anda? Tindakan ini tidak bisa dibatalkan.")) return;
    setBusy(true);
    const { error } = await supabase.from("mentor_users").delete().eq("id", mentor.id);
    if (error) {
      setBusy(false);
      return setErrors({ form: "Profil belum terhapus. Periksa koneksi lalu coba lagi." });
    }
    if (mentor.cv_url) await supabase.storage.from(CV_BUCKET).remove([mentor.cv_url]);
    await removeOldPhotos(mentor.id).catch(() => undefined);
    await removeAllKnowledgeFiles(mentor.id).catch(() => undefined);
    queryClient.removeQueries({ queryKey: ["mentor-bot", mentor.id] });
    queryClient.removeQueries({ queryKey: ["knowledge", mentor.id] });
    await refresh();
  }

  const rows: [IconName, string, string][] = [
    ["user", "Nama Lengkap", mentor.full_name],
    ["mail", "Email", mentor.email],
    ["ph", "Telepon", mentor.phone],
    ["file", "Curriculum Vitae", cvLabel(mentor.cv_url)],
    ["ck2", "Status Verifikasi", statusLabel[mentor.status] ?? mentor.status],
  ];

  return (
    <MentorShell on="/mentor/profil">
      <div className="row sp" style={{ marginBottom: 8, gap: 12, flexWrap: "wrap" }}>
        <div>
          <h3 className="pt" style={{ fontSize: 26, margin: 0 }}>
            Profil Mentor
          </h3>
          <p className="pd" style={{ margin: "4px 0 0" }}>
            Lihat, edit, dan kelola data profil mentor AI Anda
          </p>
        </div>
        <div className="wallet" style={{ margin: 0 }} title="30% dari unlock/chat mentee">
          <span className="wallet-ic" aria-hidden>
            <Icon name="wallet" />
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="m sm">Wallet mentor</div>
            <b>{formatCoins(Number(mentor.coins ?? 0))}</b>
          </div>
        </div>
      </div>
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
          src={mentor.bot?.photo_url}
          text={mentorDisplayName(mentor.full_name).charAt(0).toUpperCase()}
          style={{ width: 90, height: 90, margin: "0 auto 8px", border: "3px solid #cfe0f8", fontSize: 32 }}
        />
        <button
          className="btn out sm"
          type="button"
          disabled={busy}
          style={{ marginBottom: 12 }}
          onClick={() => photoInput.current?.click()}
        >
          <Icon name="up" /> {mentor.bot?.photo_url ? "Ganti Foto" : "Tambah Foto"}
        </button>
        <input
          ref={photoInput}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-label="Foto profil (JPG, PNG, atau WebP, maksimal 2 MB)"
          hidden
          onChange={(e) => {
            void replacePhoto(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        {errors["photo"] && (
          <div className="er" role="alert" style={{ marginBottom: 10 }}>
            {errors["photo"]}
          </div>
        )}
        <div className="row" style={{ justifyContent: "center", gap: 8, flexWrap: "wrap" }}>
          <b style={{ fontSize: 20 }}>{mentorDisplayName(mentor.full_name)}</b>
          {verified && <Verified />}
          <span className={`tag ${verified ? "g" : "w"}`}>
            {verified ? "Aktif" : statusLabel[mentor.status] ?? mentor.status}
          </span>
        </div>
        <div className="m" style={{ marginTop: 12 }}>
          <Icon name="bld" /> {mentor.bot?.institution || "—"}
        </div>
        <div
          className="g3"
          style={{
            borderTop: "1px solid var(--l)",
            marginTop: 18,
            paddingTop: 16,
            gap: 0,
            gridTemplateColumns: "repeat(3,1fr)",
          }}
        >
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
                  <button
                    className="btn out sm"
                    type="button"
                    disabled={busy}
                    onClick={() => fileInput.current?.click()}
                  >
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
          <PasswordChangeCard mentorId={mentor.id} />
          <div className="row">
            <button
              className="btn"
              type="button"
              style={{ flex: 1 }}
              onClick={() => {
                setValues({
                  full_name: mentor.full_name,
                  email: mentor.email,
                  phone: mentor.phone,
                  institution: mentor.bot?.institution ?? "",
                });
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
