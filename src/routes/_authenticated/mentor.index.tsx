import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";

import { MentorShell, useMentor } from "@/components/mentoo/mentor";
import { Icon, pageHead, type IconName } from "@/components/mentoo/ui";
import { listMentorSessions } from "@/lib/chat";
import { formatCoins } from "@/lib/coins";

export const Route = createFileRoute("/_authenticated/mentor/")({
  head: () => pageHead("Insight Mentor – Mentoo", "Ringkasan aktivitas Mentor-Twin Anda di Mentoo."),
  component: Insight,
});

function Insight() {
  const mentor = useMentor();
  const botId = mentor.bot?.id;
  const sessions = useQuery({
    queryKey: ["mentor", "chat-sessions", botId],
    enabled: Boolean(botId),
    queryFn: () => listMentorSessions(botId!),
  });

  const rows = sessions.data ?? [];
  // Data lama (legacy) hanya punya angka total di mentor_bots tanpa baris chat_sessions;
  // ambil yang terbesar supaya angka dari database tetap tampil.
  const liveChat = rows.reduce((sum, s) => sum + (s.message_count || 0), 0);
  const liveMentees = new Set(rows.map((s) => s.mentee_id)).size;
  const totalChat = Math.max(liveChat, Number(mentor.bot?.total_chats ?? 0));
  const uniqueMentees = Math.max(liveMentees, Number(mentor.bot?.total_mentees ?? 0));
  const sessionCount = rows.length || uniqueMentees;
  const avg = sessionCount === 0 ? 0 : Math.round((totalChat / sessionCount) * 10) / 10;
  const rating = Number(mentor.bot?.rating ?? 0);
  const mentorCoins = Number(mentor.coins ?? 0);

  const stats: [IconName, string, string, string?][] = [
    ["chat", String(totalChat), "Total Chat"],
    ["users", String(uniqueMentees), "Unique Mentees", "#f97316"],
    ["tr", String(avg), "Avg Chat/Session", "#16a34a"],
    ["star", rating.toFixed(1), "Rating", "#f97316"],
  ];

  return (
    <MentorShell on="/mentor">
      <div className="wallet" style={{ marginBottom: 16 }} title="30% dari unlock/chat mentee">
        <span className="wallet-ic" aria-hidden>
          <Icon name="wallet" />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="m sm">Wallet mentor</div>
          <b>{formatCoins(mentorCoins)}</b>
        </div>
      </div>
      <div className="g3" style={{ gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        <Link className="qa" to="/mentor/vault">
          <div className="ic">
            <Icon name="db" />
          </div>
          <span style={{ flex: 1 }}>Twin Vault</span>
          <Icon name="r" />
        </Link>
        <Link className="qa o" to="/mentor/riwayat">
          <div className="ic">
            <Icon name="hist" />
          </div>
          <span style={{ flex: 1 }}>Riwayat Chat</span>
          <Icon name="r" />
        </Link>
      </div>

      <h3 style={{ margin: "22px 0 12px", fontSize: 17 }}>Insight</h3>
      <div className="stats">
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
      <div className="card" style={{ padding: 24, marginTop: 18 }}>
        <div className="m b sm" style={{ marginBottom: 12 }}>
          Chat per Session
        </div>
        {sessions.isPending ? null : rows.length === 0 ? (
          <div className="m sm" style={{ textAlign: "center", padding: "48px 12px" }}>
            Belum ada sesi chat untuk ditampilkan.
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Mentee</th>
                <th>Judul</th>
                <th className="r">Pesan</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 8).map((s) => {
                const mentee = s.mentee_users as
                  | { full_name: string; email: string }
                  | { full_name: string; email: string }[]
                  | null;
                const m = Array.isArray(mentee) ? mentee[0] : mentee;
                const label = m?.full_name?.trim() || m?.email || "Mentee";
                return (
                  <tr key={s.id}>
                    <td className="b">{label}</td>
                    <td className="m">{s.title || s.last_message || "—"}</td>
                    <td className="r">{s.message_count}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </MentorShell>
  );
}
