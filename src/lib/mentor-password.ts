import { z } from "zod";

import { supabase } from "@/integrations/supabase/browser-client";
import { MIN_PASSWORD } from "@/lib/mentee-profile";

export type PasswordRequestStatus = "pending" | "approved" | "rejected" | "used" | "cancelled";

export type PasswordRequest = {
  id: string;
  status: PasswordRequestStatus;
  reason: string | null;
  requested_date: string;
  decided_date: string | null;
  used_date: string | null;
};

export const passwordRequestKey = (mentorId: string) => ["mentor", "password-request", mentorId] as const;
export const adminPasswordRequestsKey = ["admin", "password-requests"] as const;

export const REASON_MAX = 300;

export const newPasswordSchema = z
  .object({
    password: z
      .string()
      .min(MIN_PASSWORD, `Kata sandi minimal ${MIN_PASSWORD} karakter`)
      .max(72, "Kata sandi maksimal 72 karakter"),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Konfirmasi kata sandi tidak sama" });

/** Friendly Indonesian text for errors from the password request functions. */
export function passwordErrorText(err: unknown): string {
  const msg =
    err instanceof Error
      ? err.message
      : err && typeof err === "object" && typeof (err as { message?: unknown }).message === "string"
        ? (err as { message: string }).message
        : "";
  if (/request_exists/i.test(msg)) return "Masih ada permintaan yang berjalan.";
  if (/not_approved/i.test(msg)) return "Permintaan belum disetujui admin.";
  if (/invalid_password/i.test(msg)) return `Kata sandi harus ${MIN_PASSWORD}–72 karakter.`;
  if (/not a mentor|not allowed/i.test(msg)) return "Akun ini tidak diizinkan melakukan tindakan tersebut.";
  if (/PGRST20[25]|42P01|Could not find|schema cache|does not exist/i.test(msg)) {
    return "Fitur belum aktif di database. Jalankan sql/mentor_photo_and_password.sql di Supabase SQL Editor.";
  }
  return msg || "Terjadi kesalahan. Periksa koneksi lalu coba lagi.";
}

export async function fetchLatestRequest(mentorId: string): Promise<PasswordRequest | null> {
  const { data, error } = await supabase
    .from("mentor_password_requests")
    .select("id, status, reason, requested_date, decided_date, used_date")
    .eq("mentor_user_id", mentorId)
    .order("requested_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data as PasswordRequest | null;
}

export async function requestPasswordChange(reason: string): Promise<void> {
  const trimmed = reason.trim();
  const { error } = await supabase.rpc("mentor_request_password_change", trimmed ? { p_reason: trimmed } : {});
  if (error) throw error;
}

export async function cancelPasswordRequest(): Promise<void> {
  const { error } = await supabase.rpc("mentor_cancel_password_request");
  if (error) throw error;
}

export async function setNewPassword(password: string): Promise<void> {
  const { error } = await supabase.rpc("mentor_set_new_password", { p_new_password: password });
  if (error) throw error;
}

export async function decidePasswordRequest(requestId: string, approve: boolean): Promise<void> {
  const { error } = await supabase.rpc("admin_decide_password_request", {
    p_request_id: requestId,
    p_approve: approve,
  });
  if (error) throw error;
}
