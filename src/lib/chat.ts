import { supabase } from "@/integrations/supabase/browser-client";
import type { Tables } from "@/integrations/supabase/types";

export type ChatSession = Tables<"chat_sessions">;
export type ChatMessage = Tables<"chat_messages">;

export async function listMenteeSessions(menteeId: string) {
  const { data, error } = await supabase
    .from("chat_sessions")
    .select(
      "id, mentee_id, mentor_bot_id, title, last_message, message_count, created_date, updated_date, mentor_bots(id, name, institution, photo_url)",
    )
    .eq("mentee_id", menteeId)
    .order("updated_date", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function listMentorSessions(mentorBotId: string) {
  const { data, error } = await supabase
    .from("chat_sessions")
    .select(
      "id, mentee_id, mentor_bot_id, title, last_message, message_count, created_date, updated_date, mentee_users(full_name, email)",
    )
    .eq("mentor_bot_id", mentorBotId)
    .order("updated_date", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function listMessages(sessionId: string) {
  const { data, error } = await supabase
    .from("chat_messages")
    .select("id, session_id, role, content, created_date, updated_date")
    .eq("session_id", sessionId)
    .order("created_date", { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function createSession(menteeId: string, mentorBotId: string) {
  const { data, error } = await supabase
    .from("chat_sessions")
    .insert({ mentee_id: menteeId, mentor_bot_id: mentorBotId })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

/** Reuse the latest session for this mentee+bot, or create one. */
export async function ensureSession(menteeId: string, mentorBotId: string) {
  const { data: existing, error: findError } = await supabase
    .from("chat_sessions")
    .select("id")
    .eq("mentee_id", menteeId)
    .eq("mentor_bot_id", mentorBotId)
    .order("updated_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (findError) throw findError;
  if (existing) return existing.id;
  return createSession(menteeId, mentorBotId);
}

export async function insertMessage(sessionId: string, role: "user" | "assistant", content: string) {
  const text = content.trim();
  if (!text) throw new Error("Pesan kosong");
  const { data, error } = await supabase
    .from("chat_messages")
    .insert({ session_id: sessionId, role, content: text.slice(0, 20000) })
    .select("id, session_id, role, content, created_date, updated_date")
    .single();
  if (error) throw error;
  return data;
}

/**
 * Unlock a mentor bot: server RPC deducts UNLOCK_MENTOR_COST coins and
 * appends the bot id to my_mentors. Idempotent if already unlocked.
 */
export async function rememberMentor(_menteeId: string, mentorBotId: string) {
  const { data, error } = await supabase.rpc("unlock_mentor_bot", {
    p_bot_id: mentorBotId,
  });
  if (error) throw error;
  return typeof data === "number" ? data : Number(data);
}

/**
 * Charge CHAT_TURN_COST (1 coin) for one mentee message + mentor reply.
 * Must be called before persisting the turn. Requires the bot to be unlocked.
 */
export async function spendChatCoin(mentorBotId: string) {
  const { data, error } = await supabase.rpc("spend_chat_coin", {
    p_bot_id: mentorBotId,
  });
  if (error) throw error;
  return typeof data === "number" ? data : Number(data);
}

export function chatCoinError(err: unknown): string {
  const msg =
    err instanceof Error
      ? err.message
      : err && typeof err === "object" && typeof (err as { message?: unknown }).message === "string"
        ? (err as { message: string }).message
        : "";
  if (/insufficient_coins/i.test(msg)) {
    return "Coin tidak cukup. Setiap pesan + jawaban mentor memakai 1 coin. Beli coin dulu di wallet.";
  }
  if (/mentor_not_unlocked/i.test(msg)) {
    return "Buka mentor dulu sebelum chat.";
  }
  if (/spend_chat_coin|PGRST20[25]|Could not find|schema cache|does not exist/i.test(msg)) {
    return "Fitur coin chat belum aktif di database. Jalankan sql/chat_message_coin.sql di Supabase SQL Editor.";
  }
  // Only rewrite known coin/unlock errors; leave other chat/AI errors to the caller.
  if (/not_authenticated|not_a_mentee|invalid_bot/i.test(msg)) {
    return msg.includes("not_authenticated")
      ? "Masuk dulu untuk chat."
      : msg.includes("not_a_mentee")
        ? "Hanya akun mentee yang bisa chat."
        : "Mentor tidak valid.";
  }
  return "";
}
