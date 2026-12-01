import { z } from "zod";

import { signUpSchema } from "@/lib/mentee-profile";

// Rules for the mentor application form, the CV upload and the Twin Vault.
export const CV_MAX_BYTES = 10 * 1024 * 1024;
export const CV_BUCKET = "mentor-cv";
export const KNOWLEDGE_LIMIT = 10;

export const mentorFormSchema = z.object({
  name: z.string().trim().min(1, "Nama lengkap wajib diisi").max(100, "Nama maksimal 100 karakter"),
  email: z
    .string()
    .trim()
    .min(1, "Email wajib diisi")
    .max(255, "Email maksimal 255 karakter")
    .email("Format email tidak valid"),
  phone: z
    .string()
    .trim()
    .min(1, "Nomor telepon wajib diisi")
    .transform((v) => v.replace(/[\s\-().]/g, ""))
    .pipe(z.string().regex(/^\+?[0-9]{8,15}$/, "Nomor telepon harus 8–15 digit angka")),
  university: z
    .string()
    .trim()
    .min(1, "Afiliasi perguruan tinggi wajib diisi")
    .max(150, "Afiliasi perguruan tinggi maksimal 150 karakter"),
});

export type MentorForm = z.infer<typeof mentorFormSchema>;

// A mentor account needs only an email and a password; the rest comes from the application form.
export const mentorAccountSchema = signUpSchema.pick({ email: true, password: true });

// The CV must be one PDF of at most 10 MB. Returns the message to show, or null when the file is fine.
export function cvError(file: { name: string; type: string; size: number } | null): string | null {
  if (!file) return "CV wajib diunggah";
  if (file.type !== "application/pdf" || !file.name.toLowerCase().endsWith(".pdf"))
    return "CV harus berformat PDF";
  if (file.size === 0) return "Berkas CV kosong";
  if (file.size > CV_MAX_BYTES) return "Ukuran CV maksimal 10 MB";
  return null;
}

export function cvPath(userId: string): string {
  return `${userId}/cv.pdf`;
}

export const chatbotSchema = z.object({
  prompt: z.string().trim().max(4000, "Prompt maksimal 4.000 karakter"),
  personality: z.string().trim().max(1000, "Personalitas maksimal 1.000 karakter"),
});

export const knowledgeSchema = z.object({
  title: z.string().trim().min(1, "Judul wajib diisi").max(120, "Judul maksimal 120 karakter"),
  content: z.string().trim().min(1, "Isi wajib diisi").max(20000, "Isi maksimal 20.000 karakter"),
});
