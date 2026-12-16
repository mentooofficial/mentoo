import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState, type CSSProperties } from "react";

import { Icon } from "@/components/mentoo/ui";
import { supabase } from "@/integrations/supabase/browser-client";
import { rememberMentor } from "@/lib/chat";
import { UNLOCK_MENTOR_COST, fetchWalletBalance, walletQueryKey } from "@/lib/coins";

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

function unlockErrorMessage(err: unknown): string {
  const msg =
    err instanceof Error
      ? err.message
      : err && typeof err === "object" && typeof (err as { message?: unknown }).message === "string"
        ? (err as { message: string }).message
        : "";
  if (/insufficient_coins/i.test(msg)) {
    return `Coin tidak cukup. Butuh ${UNLOCK_MENTOR_COST} coin.`;
  }
  if (/bot_unavailable|invalid_bot/i.test(msg)) {
    return "Mentor ini belum tersedia untuk dibuka.";
  }
  if (/not_a_mentee|not_authenticated/i.test(msg)) {
    return "Masuk sebagai mentee dulu untuk membuka mentor.";
  }
  if (/unlock_mentor_bot|PGRST20[25]|Could not find|schema cache|does not exist/i.test(msg)) {
    return "Fitur unlock berbayar belum aktif di database. Jalankan sql/unlock_mentor_coin.sql di Supabase SQL Editor.";
  }
  return msg || "Mentor belum bisa dibuka. Periksa koneksi lalu coba lagi.";
}

function isInsufficient(err: unknown): boolean {
  const msg =
    err instanceof Error
      ? err.message
      : err && typeof err === "object" && typeof (err as { message?: unknown }).message === "string"
        ? (err as { message: string }).message
        : "";
  return /insufficient_coins/i.test(msg);
}

/**
 * Chat button for an unlocked mentor; Unlock confirmation for a locked one.
 * Unlock costs UNLOCK_MENTOR_COST coins.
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

  const wallet = useQuery({
    queryKey: walletQueryKey(userId),
    queryFn: () => fetchWalletBalance(userId),
    enabled: open,
  });

  const unlock = useMutation({
    mutationFn: async () => rememberMentor(userId, botId),
    onSuccess: async () => {
      setOpen(false);
      await Promise.all([
        qc.invalidateQueries({ queryKey: myMentorIdsKey(userId) }),
        qc.invalidateQueries({ queryKey: ["mentee", "my-mentors", userId] }),
        qc.invalidateQueries({ queryKey: ["mentee-user", userId] }),
        qc.invalidateQueries({ queryKey: walletQueryKey(userId) }),
      ]);
      onUnlocked?.();
    },
  });

  const balance = wallet.data ?? 0;
  const needCoins =
    (wallet.isSuccess && balance < UNLOCK_MENTOR_COST) || isInsufficient(unlock.error);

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
        Unlock · {UNLOCK_MENTOR_COST} coin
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
              Unlock {botName}?
            </b>
            {needCoins ? (
              <div className="er" role="alert" style={{ margin: "12px 0 16px" }}>
                Coin tidak cukup. Butuh {UNLOCK_MENTOR_COST} coin.
              </div>
            ) : unlock.isError ? (
              <div className="er" role="alert" style={{ margin: "12px 0 16px" }}>
                {unlockErrorMessage(unlock.error)}
              </div>
            ) : (
              <div style={{ height: 16 }} />
            )}
            {needCoins ? (
              <Link
                className="btn"
                to="/mentee/beli-coin"
                style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
              >
                Beli Coin <Icon name="ar" size={16} />
              </Link>
            ) : (
              <button
                type="button"
                className="btn"
                style={{ width: "100%" }}
                disabled={unlock.isPending || wallet.isPending}
                onClick={() => unlock.mutate()}
              >
                {unlock.isPending ? "Membuka..." : `Bayar ${UNLOCK_MENTOR_COST} coin`}
              </button>
            )}
          </div>
        </>
      ) : null}
    </>
  );
}
