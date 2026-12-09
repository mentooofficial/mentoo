import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";

import { PortalExit } from "@/components/mentoo/portal-exit";
import { Icon, MentooLogo } from "@/components/mentoo/ui";
import { supabase } from "@/integrations/supabase/browser-client";

const nav = [
  { to: "/admin", icon: "grid", label: "Dashboard" },
  { to: "/admin/mentor", icon: "users", label: "Kelola Mentor" },
] as const;

export function AdminShell({
  on,
  wide,
  children,
}: {
  on: (typeof nav)[number]["to"];
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="mentoo">
      <div className="shell">
        <aside className="side">
          <div className="hd">
            <MentooLogo size={28} />
            <span>Admin Dashboard</span>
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
            <PortalExit layout="side" tujuan="admin" />
          </div>
        </aside>
        <main className="main">
          <div className={`ct${wide ? " w" : ""}`}>{children}</div>
        </main>
      </div>
    </div>
  );
}

function adminInsertSql(email: string) {
  const safe = email.replace(/'/g, "''");
  return `INSERT INTO public.admin_users (id)
SELECT id FROM auth.users WHERE lower(email) = lower('${safe}')
ON CONFLICT (id) DO NOTHING;`;
}

/** Shown when is_mentoo_admin() is false — usually admin_users has no row for this login. */
export function AdminAccessNeeded({
  title,
  on,
  wide,
}: {
  title: string;
  on: (typeof nav)[number]["to"];
  wide?: boolean;
}) {
  const qc = useQueryClient();
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const user = useQuery({
    queryKey: ["auth", "user"],
    queryFn: async () => {
      const { data, error } = await supabase.auth.getUser();
      if (error) throw error;
      return data.user;
    },
  });

  const email = user.data?.email?.trim() ?? "";
  const sql = email ? adminInsertSql(email) : "";

  const activate = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("bootstrap_mentoo_admin");
      if (error) throw error;
      return Boolean(data);
    },
    onSuccess: async (ok) => {
      if (ok) {
        await qc.invalidateQueries({ queryKey: ["admin", "is-admin"] });
        return;
      }
      setNote(
        "Belum bisa diaktifkan otomatis (sudah ada admin lain, atau akun ini belum terdaftar). Jalankan SQL di bawah di Supabase SQL Editor.",
      );
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : String(err);
      if (/bootstrap_mentoo_admin|Could not find the function|PGRST202/i.test(msg)) {
        setNote(
          "Fungsi bootstrap belum ada di database. Jalankan ulang sql/admin_read_access.sql, atau cukup jalankan SQL INSERT di bawah.",
        );
        return;
      }
      setNote(msg);
    },
  });

  return (
    <AdminShell on={on} {...(wide ? { wide: true } : {})}>
      <h3 className="pt" style={{ fontSize: 26 }}>
        {title}
      </h3>
      <div className="card" style={{ padding: 22, marginTop: 18 }} role="status">
        <b>Akses admin belum aktif untuk akun ini</b>
        <p className="m" style={{ marginTop: 8 }}>
          Skrip policy mungkin sudah jalan, tapi baris di <code>admin_users</code> untuk email login Anda
          belum ada (INSERT dengan email placeholder tidak memasukkan data).
        </p>
        {email ? (
          <p className="m" style={{ marginTop: 8 }}>
            Email login saat ini: <b>{email}</b>
          </p>
        ) : null}

        <div className="row" style={{ gap: 10, marginTop: 14, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn"
            disabled={activate.isPending || !user.data}
            onClick={() => {
              setNote(null);
              activate.mutate();
            }}
          >
            {activate.isPending ? "Mengaktifkan…" : "Aktifkan akses admin"}
          </button>
          {sql ? (
            <button
              type="button"
              className="btn o"
              onClick={() => {
                void navigator.clipboard.writeText(sql).then(() => {
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 2000);
                });
              }}
            >
              {copied ? "SQL disalin" : "Salin SQL INSERT"}
            </button>
          ) : null}
        </div>

        {note ? (
          <p className="m" style={{ marginTop: 12 }} role="alert">
            {note}
          </p>
        ) : null}

        {sql ? (
          <pre
            style={{
              marginTop: 14,
              padding: 12,
              borderRadius: 10,
              background: "var(--bg, #f6f7f9)",
              border: "1px solid var(--l)",
              whiteSpace: "pre-wrap",
              fontSize: 13,
              lineHeight: 1.45,
            }}
          >
            {sql}
          </pre>
        ) : null}
      </div>
    </AdminShell>
  );
}
