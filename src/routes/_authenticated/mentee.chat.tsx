import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, Navigate, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { Avatar, Icon, LoadFailed, mentorDisplayName, pageHead } from "@/components/mentoo/ui";
import { MentorAction, useMyMentorIds } from "@/components/mentoo/unlock";
import { supabase } from "@/integrations/supabase/browser-client";
import {
  chatCoinError,
  createSession,
  ensureSession,
  insertMessage,
  listMenteeSessions,
  listMessages,
  spendChatCoin,
  type ChatMessage,
} from "@/lib/chat";
import { CHAT_TURN_COST, walletQueryKey } from "@/lib/coins";
import { generateMentorReply } from "@/lib/mentor-reply";
import { WalletChip } from "@/components/mentoo/wallet";

type ChatContext = {
  name?: string;
  prompt?: string;
  personality?: string;
  knowledge?: {
    title: string;
    type: string;
    content: string | null;
    extracted_text: unknown;
  }[];
};

type ChatSearch = { bot?: string; session?: string };

export const Route = createFileRoute("/_authenticated/mentee/chat")({
  validateSearch: (search: Record<string, unknown>): ChatSearch => ({
    ...(typeof search["bot"] === "string" && search["bot"] ? { bot: search["bot"] } : {}),
    ...(typeof search["session"] === "string" && search["session"]
      ? { session: search["session"] }
      : {}),
  }),
  head: () => pageHead("Chat – Mentoo", "Mulai percakapan dengan Mentor-Twin kamu."),
  component: Chat,
});

function Chat() {
  const { user } = Route.useRouteContext();
  const { bot: botId, session: sessionId } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const qc = useQueryClient();
  const [drawer, setDrawer] = useState(false);
  const [draft, setDraft] = useState("");
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const bot = useQuery({
    queryKey: ["mentee", "chat-bot", botId],
    enabled: Boolean(botId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("mentor_bots")
        .select("id, name, institution, photo_url, prompt, personality, is_active, verified")
        .eq("id", botId!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const sessions = useQuery({
    queryKey: ["mentee", "chat-sessions", user.id, botId],
    enabled: Boolean(botId),
    queryFn: async () => {
      const all = await listMenteeSessions(user.id);
      // Only sessions with the mentor currently open — not other mentors.
      return all.filter((s) => s.mentor_bot_id === botId);
    },
  });

  // Chat is only open for mentors the mentee has unlocked.
  const mine = useMyMentorIds(user.id);
  const unlocked = Boolean(botId && mine.data?.includes(botId));

  const ensure = useQuery({
    queryKey: ["mentee", "ensure-session", user.id, botId, sessionId],
    enabled: Boolean(botId) && unlocked && bot.isSuccess && Boolean(bot.data) && !sessionId,
    queryFn: async () => {
      const id = await ensureSession(user.id, botId!);
      await navigate({
        search: () => ({ ...(botId ? { bot: botId } : {}), session: id }),
        replace: true,
      });
      return id;
    },
  });

  const activeSessionId = sessionId ?? ensure.data ?? null;

  const messagesKey = ["mentee", "chat-messages", activeSessionId] as const;
  const messages = useQuery({
    queryKey: messagesKey,
    enabled: Boolean(activeSessionId),
    queryFn: () => listMessages(activeSessionId!),
  });

  // Twin Vault context is cached so each send does not wait on another RPC round-trip.
  const chatContext = useQuery({
    queryKey: ["mentee", "chat-context", botId],
    enabled: Boolean(botId) && unlocked,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_mentor_chat_context", { p_bot_id: botId! });
      if (error) throw error;
      return (data ?? {}) as ChatContext;
    },
  });

  const [waitingReply, setWaitingReply] = useState(false);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.data?.length, activeSessionId, waitingReply]);

  const send = useMutation({
    mutationFn: async (text: string) => {
      if (!activeSessionId || !bot.data || !botId) throw new Error("Sesi chat belum siap");

      // 1 coin per turn (pesan mentee + 1 jawaban mentor) — potong dulu di server.
      await spendChatCoin(botId);

      const payload =
        chatContext.data ??
        ((await chatContext.refetch()).data as ChatContext | undefined) ??
        ({} as ChatContext);

      const prior = qc.getQueryData<ChatMessage[]>(messagesKey) ?? messages.data ?? [];
      const forModel = [
        ...prior
          .filter((m) => m.role === "user" || m.role === "assistant")
          .map((m) => ({ role: m.role as "user" | "assistant", content: m.content })),
        { role: "user" as const, content: text },
      ];

      // Persist the mentee message and call the model in parallel for less wait.
      const [, ai] = await Promise.all([
        insertMessage(activeSessionId, "user", text),
        generateMentorReply({
          data: {
            botName: mentorDisplayName(payload.name || bot.data.name),
            prompt: payload.prompt ?? bot.data.prompt,
            personality: payload.personality ?? bot.data.personality,
            knowledge: payload.knowledge ?? [],
            messages: forModel,
          },
        }),
      ]);

      const assistant = await insertMessage(activeSessionId, "assistant", ai.reply);
      return { text, assistant };
    },
    onMutate: async (text) => {
      setDraft("");
      setWaitingReply(true);
      await qc.cancelQueries({ queryKey: messagesKey });
      const previous = qc.getQueryData<ChatMessage[]>(messagesKey) ?? [];
      const optimistic: ChatMessage = {
        id: `temp-${Date.now()}`,
        session_id: activeSessionId!,
        role: "user",
        content: text,
        created_date: new Date().toISOString(),
        updated_date: new Date().toISOString(),
      };
      qc.setQueryData<ChatMessage[]>(messagesKey, [...previous, optimistic]);
      return { previous };
    },
    onError: (_err, text, ctx) => {
      if (ctx?.previous) qc.setQueryData(messagesKey, ctx.previous);
      setDraft(text);
    },
    onSuccess: async (result) => {
      const current = qc.getQueryData<ChatMessage[]>(messagesKey) ?? [];
      const withoutTemp = current.filter((m) => !m.id.startsWith("temp-"));
      // Keep the optimistic user bubble until refetch; append assistant immediately.
      const hasUser = withoutTemp.some((m) => m.role === "user" && m.content === result.text);
      qc.setQueryData<ChatMessage[]>(messagesKey, [
        ...(hasUser ? withoutTemp : [...withoutTemp, {
          id: `local-user-${Date.now()}`,
          session_id: activeSessionId!,
          role: "user",
          content: result.text,
          created_date: new Date().toISOString(),
          updated_date: new Date().toISOString(),
        }]),
        result.assistant,
      ]);
      void qc.invalidateQueries({ queryKey: messagesKey });
      void qc.invalidateQueries({ queryKey: ["mentee", "chat-sessions", user.id] });
      void qc.invalidateQueries({ queryKey: walletQueryKey(user.id) });
    },
    onSettled: () => {
      setWaitingReply(false);
    },
  });

  const newChat = useMutation({
    mutationFn: async () => {
      if (!botId) throw new Error("Pilih mentor dulu");
      if (!unlocked) throw new Error("Buka mentor dulu");
      return createSession(user.id, botId);
    },
    onSuccess: async (id) => {
      setDrawer(false);
      await qc.invalidateQueries({ queryKey: ["mentee", "chat-sessions", user.id] });
      await navigate({ search: { ...(botId ? { bot: botId } : {}), session: id } });
    },
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || send.isPending || !activeSessionId) return;
    send.mutate(text);
  }

  const on = drawer ? "on" : "";
  const ready = Boolean(bot.data && activeSessionId);

  // The chat page has no menu entry: it opens only from a mentor's Chat button.
  if (!botId) return <Navigate to="/mentee/cari" replace />;
  if (bot.isPending || mine.isPending) return <div className="mentoo" />;
  if (bot.isError || mine.isError) {
    return (
      <LoadFailed
        onRetry={() => {
          void bot.refetch();
          void mine.refetch();
        }}
      />
    );
  }
  if (bot.data && !unlocked) {
    return (
      <div className="mentoo">
        <div className="chat">
          <header>
            <Link to="/mentee/cari" aria-label="Kembali">
              <Icon name="l" />
            </Link>
            <div>
              <div className="row b" style={{ gap: 5 }}>
                {mentorDisplayName(bot.data.name)}
              </div>
              <div className="m sm">Mentor belum dibuka</div>
            </div>
          </header>
          <div className="body">
            <div className="box" style={{ textAlign: "center", marginTop: 40 }}>
              <b style={{ fontSize: 17 }}>Buka mentor untuk mulai chat</b>
              <p className="m" style={{ margin: "8px 0 20px" }}>
                Kamu perlu membuka {mentorDisplayName(bot.data.name)} terlebih dahulu sebelum bisa chat.
              </p>
              <MentorAction
                userId={user.id}
                botId={bot.data.id}
                botName={mentorDisplayName(bot.data.name)}
                unlocked={false}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }
  if (!bot.data) {
    return (
      <div className="mentoo">
        <div className="chat">
          <header>
            <Link to="/mentee/cari" aria-label="Kembali">
              <Icon name="l" />
            </Link>
            <div>
              <div className="row b" style={{ gap: 5 }}>
                Mentor tidak ditemukan
              </div>
            </div>
          </header>
          <div className="body">
            <div className="box" style={{ textAlign: "center", marginTop: 40 }}>
              <p className="m">Mentor AI ini tidak tersedia atau belum terverifikasi.</p>
              <Link className="btn" to="/mentee/cari">
                Cari Mentor
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mentoo">
      <div className="chat">
        <header>
          <a
            role="button"
            aria-label="Buka menu"
            style={{ cursor: "pointer" }}
            onClick={() => setDrawer(true)}
          >
            <Icon name="menu" />
          </a>
          {bot.data?.photo_url ? (
            <Avatar
              src={bot.data.photo_url}
              text={mentorDisplayName(bot.data.name).charAt(0).toUpperCase()}
              style={{ width: 36, height: 36 }}
            />
          ) : (
            <span className="av" style={{ width: 36, height: 36, background: "#f1f3f5", color: "var(--m)" }}>
              <Icon name="user" size={16} />
            </span>
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="row b" style={{ gap: 5 }}>
              {bot.data ? mentorDisplayName(bot.data.name) : "Pilih Mentor"}
            </div>
            <div className="m sm">
              {bot.data?.institution || (ready ? "Mentor-Twin aktif" : "Belum ada Mentor-Twin aktif")}
            </div>
          </div>
          <WalletChip userId={user.id} />
        </header>
        <div className="body">
          <div className="box">
            {messages.isPending || (!sessionId && ensure.isPending) ? null : messages.isError ? (
              <LoadFailed onRetry={() => void messages.refetch()} />
            ) : (messages.data?.length ?? 0) === 0 ? (
              <div style={{ textAlign: "center", marginTop: 40 }}>
                <b style={{ fontSize: 17 }}>Mulai Percakapan</b>
                <p className="m" style={{ margin: "8px 0 0" }}>
                  Tulis pesan pertama untuk {bot.data ? mentorDisplayName(bot.data.name) : "mentor"}. Semua chat
                  tersimpan di riwayat.
                </p>
              </div>
            ) : (
              <>
                {messages.data?.map((m) => (
                  <div key={m.id} className={`msg${m.role === "user" ? " me" : ""}`}>
                    {m.content}
                  </div>
                ))}
                {waitingReply ? (
                  <div className="msg typing" aria-live="polite" aria-label="Mentor sedang mengetik">
                    <i />
                    <i />
                    <i />
                  </div>
                ) : null}
                <div ref={bottomRef} />
              </>
            )}
            {send.isError ? (
              <div className="er" role="alert" style={{ marginTop: 12 }}>
                {(() => {
                  const coinMsg = chatCoinError(send.error);
                  if (coinMsg) return coinMsg;
                  const err = send.error as { message?: unknown } | null;
                  const msg =
                    err instanceof Error
                      ? err.message
                      : typeof err?.message === "string"
                        ? err.message
                        : "";
                  return msg.trim() || "Jawaban mentor belum bisa dibuat. Periksa koneksi lalu coba lagi.";
                })()}
                {/insufficient_coins/i.test(
                  send.error instanceof Error
                    ? send.error.message
                    : String((send.error as { message?: string })?.message ?? ""),
                ) ? (
                  <div style={{ marginTop: 8 }}>
                    <Link className="btn sm" to="/mentee/beli-coin">
                      Beli Coin
                    </Link>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
        <form className="in2" onSubmit={onSubmit}>
          <input
            placeholder={
              waitingReply
                ? "Mentor sedang menjawab..."
                : `Tulis pesan... (${CHAT_TURN_COST} coin)`
            }
            aria-label="Tulis pesan"
            value={draft}
            disabled={!ready || waitingReply}
            onChange={(e) => setDraft(e.target.value)}
          />
          <div className="row">
            <span className="m">
              <Icon name="clip" />
            </span>
            <button
              className={`snd${draft.trim() || waitingReply ? " on" : ""}`}
              type="submit"
              aria-label={waitingReply ? "Mengirim..." : "Kirim"}
              aria-busy={waitingReply}
              disabled={!ready || waitingReply || !draft.trim()}
            >
              {waitingReply ? <span className="spin" aria-hidden /> : <Icon name="send" />}
            </button>
          </div>
        </form>
        <div className={`ov ${on}`} onClick={() => setDrawer(false)} />
        <aside className={`dw ${on}`} aria-hidden={!drawer}>
          <div className="row sp dh">
            <Link className="row" style={{ gap: 12, cursor: "pointer" }} to="/mentee">
              <Icon name="l" /> Kembali
            </Link>
            <a
              role="button"
              aria-label="Tutup menu"
              style={{ cursor: "pointer", color: "var(--m)" }}
              onClick={() => setDrawer(false)}
            >
              <Icon name="x" />
            </a>
          </div>
          <div style={{ padding: "14px 15px", borderBottom: "1px solid var(--l)" }}>
            <button
              className="btn"
              type="button"
              style={{ width: "100%" }}
              disabled={!botId || newChat.isPending}
              onClick={() => newChat.mutate()}
            >
              <Icon name="chat" /> Chat Baru
            </button>
          </div>
          <div
            className="m b sm"
            style={{ padding: "16px 15px 8px", textTransform: "uppercase", letterSpacing: ".3px" }}
          >
            Riwayat Chat
            {bot.data ? ` · ${mentorDisplayName(bot.data.name)}` : ""}
          </div>
          {sessions.isPending ? null : sessions.isError ? (
            <div className="m sm" style={{ padding: "8px 15px 16px" }}>
              Riwayat belum bisa dimuat.
            </div>
          ) : (sessions.data?.length ?? 0) === 0 ? (
            <div className="m sm" style={{ padding: "8px 15px 16px" }}>
              Belum ada riwayat percakapan dengan mentor ini.
            </div>
          ) : (
            sessions.data?.map((s, i) => {
              const active = s.id === activeSessionId;
              const label = s.title?.trim() || `Percakapan ${sessions.data!.length - i}`;
              return (
                <button
                  key={s.id}
                  type="button"
                  className="row"
                  style={{
                    width: "100%",
                    textAlign: "left",
                    padding: "12px 15px",
                    border: 0,
                    background: active ? "#f1f3f5" : "transparent",
                    cursor: "pointer",
                    gap: 10,
                  }}
                  onClick={() => {
                    setDrawer(false);
                    void navigate({
                      search: { bot: botId!, session: s.id },
                    });
                  }}
                >
                  <Avatar
                    src={bot.data?.photo_url}
                    text={mentorDisplayName(bot.data?.name ?? "?").charAt(0).toUpperCase()}
                    style={{ width: 36, height: 36 }}
                  />
                  <span style={{ minWidth: 0, flex: 1 }}>
                    <span className="b sm" style={{ display: "block" }}>
                      {label}
                    </span>
                    <span className="m sm" style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {s.last_message || "Belum ada pesan"}
                    </span>
                  </span>
                </button>
              );
            })
          )}
        </aside>
      </div>
    </div>
  );
}
