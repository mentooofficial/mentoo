import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { AdminAccessNeeded, AdminShell } from "@/components/mentoo/admin";
import { PasswordRequestsCard } from "@/components/mentoo/admin-password-requests";
import { Avatar, Icon, LoadFailed, Verified, mentorDisplayName, pageHead } from "@/components/mentoo/ui";
import { supabase } from "@/integrations/supabase/browser-client";

export const Route = createFileRoute("/_authenticated/admin/mentor")({
  head: () =>
    pageHead(
      "Kelola Mentor – Mentoo",
      "Kelola mentor pengguna, Mentor AI, dan centang biru dalam satu tampilan.",
    ),
  component: KelolaMentor,
});

type BotRow = {
  id: string;
  name: string;
  institution: string | null;
  photo_url: string | null;
  verified: boolean;
  is_active: boolean;
  total_mentees: number;
  total_chats: number;
  rating: number;
};

function errorText(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "string") return err;
  if (err && typeof err === "object") {
    const o = err as { message?: unknown; error_description?: unknown; details?: unknown; hint?: unknown };
    if (typeof o.message === "string" && o.message) return o.message;
    if (typeof o.error_description === "string" && o.error_description) return o.error_description;
    if (typeof o.details === "string" && o.details) return o.details;
    if (typeof o.hint === "string" && o.hint) return o.hint;
  }
  return "Perubahan belum tersimpan. Coba lagi.";
}

function statusLabel(status: string) {
  if (status === "active") return "Aktif";
  if (status === "rejected") return "Ditolak";
  if (status === "inactive") return "Nonaktif";
  return "Menunggu";
}

function KelolaMentor() {
  const qc = useQueryClient();
  const [open, setOpen] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeOk, setNoticeOk] = useState(false);

  const adminCheck = useQuery({
    queryKey: ["admin", "is-admin"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("is_mentoo_admin");
      if (error) throw error;
      return Boolean(data);
    },
  });

  const mentors = useQuery({
    queryKey: ["admin", "mentor-users"],
    enabled: adminCheck.data === true,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("mentor_users")
        .select(
          "id, full_name, email, status, specialist, cv_url, mentor_bots(id, name, institution, photo_url, verified, is_active, total_mentees, total_chats, rating)",
        )
        .order("created_date", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  async function refreshLists() {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["admin", "mentor-users"] }),
      qc.invalidateQueries({ queryKey: ["mentee", "active-bots"] }),
      qc.invalidateQueries({ queryKey: ["mentee", "active-bots", "home"] }),
      qc.invalidateQueries({ queryKey: ["admin", "mentor-users"] }),
    ]);
    await mentors.refetch();
  }

  const setActive = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      const { data, error } = await supabase.rpc("admin_set_mentor_active", {
        p_mentor_id: id,
        p_active: active,
      });
      if (error) throw error;
      if (!data) throw new Error("Mentor tidak ditemukan.");
      return true;
    },
    onSuccess: async (_ok, vars) => {
      setNoticeOk(true);
      setNotice(
        vars.active
          ? "Mentor diaktifkan dan Mentor AI diverifikasi. Data tersimpan."
          : "Mentor dinonaktifkan. Data tersimpan.",
      );
      await refreshLists();
    },
    onError: (err) => {
      setNoticeOk(false);
      const msg = errorText(err);
      if (/admin_set_mentor_active|PGRST202|Could not find the function|schema cache/i.test(msg)) {
        setNotice(
          "Fungsi belum ada di database. Jalankan sql/mentor_access_and_revenue.sql di Supabase SQL Editor.",
        );
        return;
      }
      if (/not allowed/i.test(msg)) {
        setNotice("Akun ini bukan admin. Daftarkan email Anda di admin_users.");
        return;
      }
      setNotice(msg);
    },
  });

  const setVerified = useMutation({
    mutationFn: async ({ id, verified }: { id: string; verified: boolean }) => {
      const { data, error } = await supabase.rpc("admin_set_mentor_verified", {
        p_mentor_id: id,
        p_verified: verified,
      });
      if (error) throw error;
      if (!data) throw new Error("Mentor AI untuk mentor ini belum ada.");
      return true;
    },
    onSuccess: async (_ok, vars) => {
      setNoticeOk(true);
      setNotice(
        vars.verified
          ? "Mentor AI diverifikasi dan diaktifkan. Data tersimpan."
          : "Verifikasi Mentor AI dicabut. Data tersimpan.",
      );
      await refreshLists();
    },
    onError: (err) => {
      setNoticeOk(false);
      const msg = errorText(err);
      if (/admin_set_mentor_verified|PGRST202|Could not find the function|schema cache/i.test(msg)) {
        setNotice(
          "Fungsi belum ada di database. Jalankan sql/mentor_access_and_revenue.sql di Supabase SQL Editor.",
        );
        return;
      }
      if (/not allowed/i.test(msg)) {
        setNotice("Akun ini bukan admin. Daftarkan email Anda di admin_users.");
        return;
      }
      setNotice(msg);
    },
  });

  if (adminCheck.isPending) return <div className="mentoo" />;
  if (adminCheck.isError) return <LoadFailed onRetry={() => void adminCheck.refetch()} />;
  if (!adminCheck.data) {
    return <AdminAccessNeeded title="Kelola Mentor" on="/admin/mentor" />;
  }

  if (mentors.isPending) return <div className="mentoo" />;
  if (mentors.isError) return <LoadFailed onRetry={() => void mentors.refetch()} />;

  const needle = q.trim().toLowerCase();
  const list = mentors.data.filter(
    (m) =>
      !needle ||
      m.full_name.toLowerCase().includes(needle) ||
      m.email.toLowerCase().includes(needle) ||
      m.specialist.some((s) => s.toLowerCase().includes(needle)),
  );
  const busyId = setActive.isPending
    ? setActive.variables?.id
    : setVerified.isPending
      ? setVerified.variables?.id
      : null;

  return (
    <AdminShell on="/admin/mentor">
      <h3 className="pt" style={{ fontSize: 26 }}>
        Kelola Mentor
      </h3>
      <p className="pd">
        Atur status mentor (Aktif/Nonaktif) dan verifikasi Mentor AI. Perubahan disimpan ke database.
      </p>

      {notice ? (
        <div
          className="card"
          style={{
            padding: 14,
            marginBottom: 16,
            borderColor: noticeOk ? "#bbf7d0" : "#fecaca",
            background: noticeOk ? "#f0fdf4" : "#fff",
          }}
          role="status"
        >
          <span className="m" style={{ color: noticeOk ? "#166534" : "#b91c1c" }}>
            {notice}
          </span>
        </div>
      ) : null}

      <PasswordRequestsCard mentors={mentors.data} />

      <div className="card row" style={{ padding: "14px 16px", marginBottom: 22, color: "var(--m)" }}>
        <Icon name="search" />
        <input
          className="in"
          style={{ border: 0, padding: 0 }}
          placeholder="Cari mentor..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Cari mentor"
        />
      </div>

      {list.length === 0 ? (
        <div
          className="card m"
          style={{
            padding: 18,
            textAlign: "center",
            border: "1px solid var(--l)",
            boxShadow: "none",
          }}
        >
          {needle ? `Tidak ada mentor untuk “${q.trim()}”.` : "Belum ada mentor terdaftar."}
        </div>
      ) : (
        list.map((m) => {
          const bots = m.mentor_bots as BotRow[] | BotRow | null;
          const bot = Array.isArray(bots) ? bots[0] ?? null : bots;
          const aktif = m.status === "active";
          const expanded = open === m.id;
          const rowBusy = busyId === m.id;
          return (
            <div className="card item" key={m.id}>
              <div className="row">
                <Avatar
                  src={bot?.photo_url}
                  text={mentorDisplayName(m.full_name).charAt(0).toUpperCase()}
                  variant="or"
                />
                <div style={{ flex: 1 }}>
                  <div className="row" style={{ gap: 8 }}>
                    <b style={{ fontSize: 16 }}>{mentorDisplayName(m.full_name)}</b>
                    <span className={`tag${aktif ? " g" : ""}`}>
                      <Icon name="ck2" size={12} />
                      {statusLabel(m.status)}
                    </span>
                    {bot?.verified ? (
                      <span className="tag g">
                        <Icon name="ck2" size={12} />
                        Bot verified
                      </span>
                    ) : null}
                    {m.cv_url ? (
                      <span className="tag" style={{ border: "1px solid #bcd6f7" }}>
                        <Icon name="ck2" size={12} />
                        CV
                      </span>
                    ) : null}
                  </div>
                  <div className="m">{m.email}</div>
                  <div className="m sm">{bot?.institution || m.specialist.join(", ") || "—"}</div>
                </div>
                <select
                  className="in"
                  style={{ width: 130, padding: "8px 10px" }}
                  value={aktif ? "active" : "inactive"}
                  aria-label={`Status ${m.full_name}`}
                  disabled={rowBusy}
                  onChange={(e) => {
                    const next = e.target.value === "active";
                    if (next === aktif) return;
                    setActive.mutate({ id: m.id, active: next });
                  }}
                >
                  <option value="active">Aktif</option>
                  <option value="inactive">Nonaktif</option>
                </select>
                <button
                  type="button"
                  className="ib"
                  style={{ color: "inherit" }}
                  aria-expanded={expanded}
                  aria-label={expanded ? `Tutup detail ${m.full_name}` : `Buka detail ${m.full_name}`}
                  onClick={() => setOpen(expanded ? null : m.id)}
                >
                  <Icon name={expanded ? "u" : "d"} />
                </button>
              </div>

              {expanded ? (
                bot ? (
                  <div className="row sp" style={{ borderTop: "1px solid var(--l)", marginTop: 14, paddingTop: 14 }}>
                    <div className="row">
                      <Avatar
                        src={bot.photo_url}
                        text={mentorDisplayName(bot.name).charAt(0).toUpperCase()}
                        variant="p1"
                        style={{ width: 42, height: 42 }}
                      />
                      <div>
                        <div className="row" style={{ gap: 6 }}>
                          <b>{mentorDisplayName(bot.name)}</b>
                          {bot.verified ? <Verified /> : null}
                          <span className={`tag${bot.is_active ? " g" : ""}`}>
                            {bot.is_active ? "Bot Aktif" : "Bot Nonaktif"}
                          </span>
                        </div>
                        <div className="m sm row" style={{ gap: 4 }}>
                          <Icon name="bld" size={12} /> {bot.institution || "—"}
                        </div>
                        <div className="m sm">
                          <span style={{ color: "var(--o)" }}>★</span> {bot.rating} &nbsp;{" "}
                          <Icon name="users" size={12} /> {bot.total_mentees} &nbsp; {bot.total_chats} chat
                        </div>
                      </div>
                    </div>
                    <div className="row" style={{ gap: 8 }}>
                      {bot.verified ? (
                        <button
                          type="button"
                          className="btn out"
                          disabled={rowBusy}
                          onClick={() => setVerified.mutate({ id: m.id, verified: false })}
                        >
                          {rowBusy ? "Menyimpan…" : "Cabut verified"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn"
                          disabled={rowBusy}
                          onClick={() => setVerified.mutate({ id: m.id, verified: true })}
                        >
                          <Icon name="ck2" /> {rowBusy ? "Menyimpan…" : "Verifikasi bot"}
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="row sp" style={{ borderTop: "1px solid var(--l)", marginTop: 14, paddingTop: 14 }}>
                    <div className="m sm">Belum ada Mentor AI untuk mentor ini.</div>
                  </div>
                )
              ) : null}
            </div>
          );
        })
      )}
    </AdminShell>
  );
}
