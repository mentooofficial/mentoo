import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";

import { MentorShell, useMentor } from "@/components/mentoo/mentor";
import { Avatar, Icon, LoadFailed, pageHead } from "@/components/mentoo/ui";
import { listMentorSessions } from "@/lib/chat";

export const Route = createFileRoute("/_authenticated/mentor/riwayat/")({
  head: () => pageHead("Riwayat Percakapan – Mentoo", "Riwayat percakapan mentee dengan Mentor-Twin Anda."),
  component: Riwayat,
});

function Riwayat() {
  const mentor = useMentor();
  const botId = mentor.bot?.id;
  const sessions = useQuery({
    queryKey: ["mentor", "chat-sessions", botId],
    enabled: Boolean(botId),
    queryFn: () => listMentorSessions(botId!),
  });

  return (
    <MentorShell on="/mentor">
      <div className="row" style={{ marginBottom: 18 }}>
        <Link
          className="av"
          to="/mentor"
          aria-label="Kembali ke Insight"
          style={{ background: "#f1f3f5", color: "var(--t)", width: 38, height: 38 }}
        >
          <Icon name="l" />
        </Link>
        <h3 className="pt" style={{ fontSize: 22 }}>
          Riwayat Percakapan
        </h3>
      </div>
      {!botId ? (
        <div
          className="card m"
          style={{
            padding: 18,
            textAlign: "center",
            border: "1px solid var(--l)",
            boxShadow: "none",
          }}
        >
          Buat Mentor AI di Twin Vault terlebih dahulu.
        </div>
      ) : sessions.isPending ? null : sessions.isError ? (
        <LoadFailed onRetry={() => void sessions.refetch()} />
      ) : sessions.data.length === 0 ? (
        <div
          className="card m"
          style={{
            padding: 18,
            textAlign: "center",
            border: "1px solid var(--l)",
            boxShadow: "none",
          }}
        >
          Belum ada riwayat percakapan.
        </div>
      ) : (
        sessions.data.map((s) => {
          const mentee = s.mentee_users as
            | { full_name: string; email: string }
            | { full_name: string; email: string }[]
            | null;
          const m = Array.isArray(mentee) ? mentee[0] : mentee;
          const label = m?.full_name?.trim() || m?.email || "Mentee";
          return (
            <Link
              key={s.id}
              className="card item"
              to="/mentor/riwayat/$nama"
              params={{ nama: s.id }}
              style={{ display: "block", textDecoration: "none", color: "inherit" }}
            >
              <div className="row">
                <Avatar text={label.charAt(0).toUpperCase()} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <b style={{ fontSize: 15 }}>{label}</b>
                  <div className="m sm" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {s.last_message || s.title || "Belum ada pesan"}
                  </div>
                </div>
                <div className="m sm">{s.message_count} pesan</div>
                <Icon name="r" />
              </div>
            </Link>
          );
        })
      )}
    </MentorShell>
  );
}
