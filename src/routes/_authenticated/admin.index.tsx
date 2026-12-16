import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";

import { AdminAccessNeeded, AdminShell } from "@/components/mentoo/admin";
import { Avatar, Icon, LoadFailed, mentorDisplayName, pageHead, type IconName } from "@/components/mentoo/ui";
import { supabase } from "@/integrations/supabase/browser-client";
import { formatCoins } from "@/lib/coins";

export const Route = createFileRoute("/_authenticated/admin/")({
  head: () => pageHead("Dashboard Admin – Mentoo", "Ringkasan Mentor AI, mentee, dan chat di Mentoo."),
  component: AdminDashboard,
});

function AdminDashboard() {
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
          "id, full_name, status, specialist, mentor_bots(id, name, institution, photo_url, total_mentees, total_chats, rating, verified, is_active)",
        )
        .order("created_date", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const menteeCount = useQuery({
    queryKey: ["admin", "mentee-count"],
    enabled: adminCheck.data === true,
    queryFn: async () => {
      const { count, error } = await supabase
        .from("mentee_users")
        .select("id", { count: "exact", head: true });
      if (error) throw error;
      return count ?? 0;
    },
  });

  const chatStats = useQuery({
    queryKey: ["admin", "chat-stats"],
    enabled: adminCheck.data === true,
    queryFn: async () => {
      const [messages, sessions] = await Promise.all([
        supabase.from("chat_messages").select("id", { count: "exact", head: true }),
        supabase.from("chat_sessions").select("mentee_id"),
      ]);
      if (messages.error) throw messages.error;
      if (sessions.error) throw sessions.error;
      const mentees = new Set((sessions.data ?? []).map((s) => s.mentee_id));
      const total = messages.count ?? 0;
      const avg = mentees.size === 0 ? 0 : Math.round((total / mentees.size) * 10) / 10;
      return { total, avg };
    },
  });

  const adminWallet = useQuery({
    queryKey: ["admin", "wallet"],
    enabled: adminCheck.data === true,
    queryFn: async () => {
      const { data, error } = await supabase.from("admin_users").select("coins").limit(1).maybeSingle();
      if (error) throw error;
      return data?.coins ?? 0;
    },
  });

  if (adminCheck.isPending) return <div className="mentoo" />;
  if (adminCheck.isError) {
    return (
      <LoadFailed
        onRetry={() => {
          void adminCheck.refetch();
        }}
      />
    );
  }

  if (!adminCheck.data) {
    return <AdminAccessNeeded title="Dashboard Admin" on="/admin" wide />;
  }

  if (mentors.isPending || menteeCount.isPending || chatStats.isPending || adminWallet.isPending) {
    return <div className="mentoo" />;
  }
  if (mentors.isError || menteeCount.isError || chatStats.isError || adminWallet.isError) {
    return (
      <LoadFailed
        onRetry={() => {
          void mentors.refetch();
          void menteeCount.refetch();
          void chatStats.refetch();
          void adminWallet.refetch();
        }}
      />
    );
  }

  const mentorRows = mentors.data;
  const twinCount = mentorRows.filter((m) => {
    const bots = m.mentor_bots as
      | { verified?: boolean; is_active?: boolean }[]
      | { verified?: boolean; is_active?: boolean }
      | null;
    const bot = Array.isArray(bots) ? bots[0] : bots;
    return m.status === "active" || bot?.verified === true;
  }).length;

  const stats: [IconName, string, string, string?][] = [
    ["bot", String(twinCount), "Total Mentor AI"],
    ["users", String(menteeCount.data), "Total Mentee", "#f97316"],
    ["chat", String(chatStats.data.total), "Total Chat", "#16a34a"],
    ["tr", String(chatStats.data.avg), "Avg Chat/User", "#8b5cf6"],
  ];

  return (
    <AdminShell on="/admin" wide>
      <div className="row sp" style={{ marginBottom: 20, gap: 12, flexWrap: "wrap" }}>
        <h3 className="pt" style={{ fontSize: 26, margin: 0 }}>
          Dashboard Admin
        </h3>
        <div className="row" style={{ gap: 12, marginLeft: "auto", flexWrap: "wrap" }}>
          <div className="wallet" style={{ margin: 0 }} title="70% dari unlock/chat mentee">
            <span className="wallet-ic" aria-hidden>
              <Icon name="wallet" />
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="m sm">Wallet admin</div>
              <b>{formatCoins(adminWallet.data)}</b>
            </div>
          </div>
          <select className="in" style={{ width: 185 }} aria-label="Filter mentor" defaultValue="Semua Mentor">
            <option>Semua Mentor</option>
            {mentorRows.map((m) => (
              <option key={m.id}>{mentorDisplayName(m.full_name)}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="stats f">
        {stats.map(([icon, value, label, color]) => (
          <div className="card st" key={label}>
            <div className="ic" {...(color ? { style: { color } } : {})}>
              <Icon name={icon} />
            </div>
            <div>
              <b>{value}</b>
              <span>{label}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="g3" style={{ gridTemplateColumns: "1fr 1fr", margin: "24px 0" }}>
        <div className="card" style={{ padding: 22 }}>
          <b style={{ fontSize: 17 }}>Mentor Paling Sering Digunakan</b>
          <div className="m sm" style={{ textAlign: "center", padding: "48px 12px" }}>
            Belum ada data penggunaan mentor.
          </div>
        </div>

        <div className="card" style={{ padding: 22 }}>
          <b style={{ fontSize: 17 }}>Distribusi Spesialisasi</b>
          <div className="m sm" style={{ textAlign: "center", padding: "48px 12px" }}>
            Belum ada data spesialisasi mentor.
          </div>
        </div>
      </div>

      <div className="card" style={{ padding: 22 }}>
        <b style={{ fontSize: 17 }}>Detail Mentor AI</b>
        {mentorRows.length === 0 ? (
          <div className="m sm" style={{ textAlign: "center", padding: "28px 12px" }}>
            Belum ada mentor untuk ditampilkan.
          </div>
        ) : (
          <table style={{ marginTop: 14 }}>
            <thead>
              <tr>
                <th>Nama</th>
                <th>Afiliasi</th>
                <th className="r">Status</th>
                <th className="r">Mentees</th>
                <th className="r">Chats</th>
                <th className="r">Rating</th>
              </tr>
            </thead>
            <tbody>
              {mentorRows.map((m) => {
                const bots = m.mentor_bots as
                  | {
                      institution: string | null;
                      photo_url: string | null;
                      total_mentees: number;
                      total_chats: number;
                      rating: number;
                    }[]
                  | {
                      institution: string | null;
                      photo_url: string | null;
                      total_mentees: number;
                      total_chats: number;
                      rating: number;
                    }
                  | null;
                const bot = Array.isArray(bots) ? bots[0] : bots;
                return (
                  <tr key={m.id}>
                    <td className="b">
                      <div className="row" style={{ gap: 10 }}>
                        <Avatar
                          src={bot?.photo_url}
                          text={mentorDisplayName(m.full_name).charAt(0).toUpperCase()}
                          variant="or"
                          style={{ width: 32, height: 32, fontSize: 13 }}
                        />
                        <span>{mentorDisplayName(m.full_name)}</span>
                      </div>
                    </td>
                    <td className="m">{bot?.institution || m.specialist.join(", ") || "—"}</td>
                    <td className="r m">{m.status}</td>
                    <td className="r">{bot?.total_mentees ?? 0}</td>
                    <td className="r">{bot?.total_chats ?? 0}</td>
                    <td className="r">
                      <span style={{ color: "var(--o)" }}>★</span> {bot?.rating ?? 0}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </AdminShell>
  );
}
