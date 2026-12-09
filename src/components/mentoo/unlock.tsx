import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState, type CSSProperties } from "react";

import { supabase } from "@/integrations/supabase/browser-client";
import { rememberMentor } from "@/lib/chat";

export const myMentorIdsKey = (userId: string) => ["mentee", "my-mentor-ids", userId];

/** IDs of the mentors this mentee has unlocked (mentee_users.my_mentors). */
export function useMyMentorIds(userId: string) {
  return useQuery({
    queryKey: myMentorIdsKey(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("mentee_users")
        .select("my_mentors")
        .eq("id", userId)
        .maybeSingle();
      if (error) throw error;
      return data?.my_mentors ?? [];
    },
  });
}

/**
 * Chat button for an unlocked mentor; "Buka Mentor" with a confirmation
 * dialog for a locked one. Chat is only possible after unlocking.
 */
export function MentorAction({
  userId,
  botId,
  botName,
  unlocked,
  className = "btn",
  style,
  onUnlocked,
}: {
  userId: string;
  botId: string;
  botName: string;
  unlocked: boolean;
  className?: string;
  style?: CSSProperties | undefined;
  onUnlocked?: (() => void) | undefined;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  const unlock = useMutation({
    mutationFn: async () => {
      await rememberMentor(userId, botId);
    },
    onSuccess: async () => {
      setOpen(false);
      await Promise.all([
        qc.invalidateQueries({ queryKey: myMentorIdsKey(userId) }),
        qc.invalidateQueries({ queryKey: ["mentee", "my-mentors", userId] }),
        qc.invalidateQueries({ queryKey: ["mentee-user", userId] }),
      ]);
      onUnlocked?.();
    },
  });

  if (unlocked) {
    return (
      <Link className={className} {...(style ? { style } : {})} to="/mentee/chat" search={{ bot: botId }}>
        Chat
      </Link>
    );
  }

  return (
    <>
      <button
        type="button"
        className={className}
        {...(style ? { style } : {})}
        onClick={() => {
          unlock.reset();
          setOpen(true);
        }}
      >
        Buka Mentor
      </button>
      {open ? (
        <>
          <div className="ov on" style={{ zIndex: 40 }} onClick={() => !unlock.isPending && setOpen(false)} />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={`unlock-title-${botId}`}
            className="card"
            style={{
              position: "fixed",
              zIndex: 50,
              left: "50%",
              top: "50%",
              transform: "translate(-50%, -50%)",
              width: "min(360px, calc(100vw - 32px))",
              padding: 22,
              textAlign: "left",
            }}
          >
            <b id={`unlock-title-${botId}`} style={{ fontSize: 17 }}>
              Buka {botName}?
            </b>
            <p className="m" style={{ margin: "8px 0 16px" }}>
              Setelah dibuka, {botName} masuk ke daftar <b>Mentor Saya</b> dan kamu bisa langsung chat
              dengannya. Lanjutkan?
            </p>
            {unlock.isError ? (
              <div className="er" role="alert" style={{ marginBottom: 12 }}>
                Mentor belum bisa dibuka. Periksa koneksi lalu coba lagi.
              </div>
            ) : null}
            <div className="row" style={{ gap: 10 }}>
              <button
                type="button"
                className="btn out"
                style={{ flex: 1 }}
                disabled={unlock.isPending}
                onClick={() => setOpen(false)}
              >
                Batal
              </button>
              <button
                type="button"
                className="btn"
                style={{ flex: 1 }}
                disabled={unlock.isPending}
                onClick={() => unlock.mutate()}
              >
                {unlock.isPending ? "Membuka..." : "Ya, Buka Mentor"}
              </button>
            </div>
          </div>
        </>
      ) : null}
    </>
  );
}
