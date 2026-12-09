import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";

import { MentorShell, useMentor } from "@/components/mentoo/mentor";
import { Icon, LoadFailed, pageHead } from "@/components/mentoo/ui";
import { supabase } from "@/integrations/supabase/browser-client";
import { listMessages } from "@/lib/chat";

export const Route = createFileRoute("/_authenticated/mentor/riwayat/$nama")({
  head: () => pageHead("Detail Percakapan – Mentoo", "Detail percakapan mentee dengan Mentor-Twin Anda."),
  component: RiwayatDetail,
});

function RiwayatDetail() {
  const { nama: sessionId } = Route.useParams();
  const mentor = useMentor();
  const botId = mentor.bot?.id;

  const session = useQuery({
    queryKey: ["mentor", "chat-session", sessionId],
    enabled: Boolean(botId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("chat_sessions")
        .select(
          "id, title, last_message, message_count, updated_date, mentor_bot_id, mentee_users(full_name, email)",
        )
        .eq("id", sessionId)
        .eq("mentor_bot_id", botId!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const messages = useQuery({
    queryKey: ["mentor", "chat-messages", sessionId],
    enabled: Boolean(session.data),
    queryFn: () => listMessages(sessionId),
  });

  const mentee = session.data?.mentee_users as
    | { full_name: string; email: string }
    | { full_name: string; email: string }[]
    | null
    | undefined;
  const m = Array.isArray(mentee) ? mentee[0] : mentee;
  const label = m?.full_name?.trim() || m?.email || "Percakapan";

  return (
    <MentorShell on="/mentor">
      <div className="row" style={{ marginBottom: 18 }}>
        <Link
          className="av"
          to="/mentor/riwayat"
          aria-label="Kembali ke Riwayat Percakapan"
          style={{ background: "#f1f3f5", color: "var(--t)", width: 38, height: 38 }}
        >
          <Icon name="l" />
        </Link>
        <b style={{ fontSize: 20 }}>{session.isPending ? "Memuat…" : session.data ? label : "Percakapan tidak ditemukan"}</b>
      </div>

      {session.isPending ? null : session.isError ? (
        <LoadFailed onRetry={() => void session.refetch()} />
      ) : !session.data ? (
        <div
          className="card m"
          style={{
            padding: 18,
            textAlign: "center",
            border: "1px solid var(--l)",
            boxShadow: "none",
          }}
        >
          Belum ada detail percakapan untuk ditampilkan.
        </div>
      ) : messages.isPending ? null : messages.isError ? (
        <LoadFailed onRetry={() => void messages.refetch()} />
      ) : messages.data.length === 0 ? (
        <div
          className="card m"
          style={{
            padding: 18,
            textAlign: "center",
            border: "1px solid var(--l)",
            boxShadow: "none",
          }}
        >
          Belum ada pesan di sesi ini.
        </div>
      ) : (
        <div className="card" style={{ padding: 18 }}>
          {messages.data.map((msg) => (
            <div
              key={msg.id}
              className={`msg${msg.role === "user" ? " me" : ""}`}
              style={{ maxWidth: "92%" }}
            >
              <div className="m sm" style={{ marginBottom: 4, opacity: 0.8 }}>
                {msg.role === "user" ? label : mentor.bot?.name || "Mentor AI"}
              </div>
              {msg.content}
            </div>
          ))}
        </div>
      )}
    </MentorShell>
  );
}
