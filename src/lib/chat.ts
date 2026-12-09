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

/** Keep Mentor Saya in sync when a mentee opens a bot. */
export async function rememberMentor(menteeId: string, mentorBotId: string) {
  const { data, error } = await supabase
    .from("mentee_users")
    .select("my_mentors")
    .eq("id", menteeId)
    .maybeSingle();
  if (error) throw error;
  const current = data?.my_mentors ?? [];
  if (current.includes(mentorBotId)) return;
  const { error: updateError } = await supabase
    .from("mentee_users")
    .update({ my_mentors: [...current, mentorBotId] })
    .eq("id", menteeId);
  if (updateError) throw updateError;
}
