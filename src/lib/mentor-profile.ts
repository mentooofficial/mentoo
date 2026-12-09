import { z } from "zod";

import { signUpSchema } from "@/lib/mentee-profile";

// Rules for the mentor application form, the CV upload and the Twin Vault.
export const CV_MAX_BYTES = 10 * 1024 * 1024;
export const CV_BUCKET = "mentor-cv";
export const KNOWLEDGE_BUCKET = "mentor-knowledge";
export const KNOWLEDGE_MAX_BYTES = 10 * 1024 * 1024;
export const KNOWLEDGE_LIMIT = 10;

export const mentorFormSchema = z.object({
  full_name: z.string().trim().min(1, "Nama lengkap wajib diisi").max(100, "Nama maksimal 100 karakter"),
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
  institution: z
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

// Profile photo: public bucket, one folder per mentor (folder = account id).
export const PHOTO_BUCKET = "mentor-photos";
export const PHOTO_MAX_BYTES = 2 * 1024 * 1024;
const PHOTO_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function photoError(file: { type: string; size: number }): string | null {
  if (!PHOTO_TYPES[file.type]) return "Foto harus berformat JPG, PNG, atau WebP";
  if (file.size === 0) return "Berkas foto kosong";
  if (file.size > PHOTO_MAX_BYTES) return "Ukuran foto maksimal 2 MB";
  return null;
}

export function photoPath(userId: string, mimeType: string): string {
  return `${userId}/profil-${Date.now()}.${PHOTO_TYPES[mimeType] ?? "jpg"}`;
}

export const chatbotSchema = z.object({
  prompt: z.string().trim(),
  personality: z.string().trim(),
});

export const knowledgeTypes = ["file", "text"] as const;
export type KnowledgeType = (typeof knowledgeTypes)[number];

export const knowledgeSchema = z
  .object({
    title: z.string().trim().min(1, "Judul wajib diisi").max(120, "Judul maksimal 120 karakter"),
    type: z.enum(knowledgeTypes),
    content: z.string().trim().max(20000, "Isi maksimal 20.000 karakter").default(""),
  })
  .superRefine((v, ctx) => {
    if (v.type === "text" && v.content.length < 1) {
      ctx.addIssue({ code: "custom", path: ["content"], message: "Isi teks wajib diisi untuk tipe text" });
    }
  });

const knowledgeMime = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

/** Value for <input type="file" accept>: PDF, Word, and Excel (xlsx). */
export const KNOWLEDGE_ACCEPT =
  ".pdf,.docx,.doc,.xlsx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const FILE_FORMAT_HINT = "Berkas harus PDF, DOCX, atau XLSX";

export function knowledgeFileError(file: { name: string; type: string; size: number } | null): string | null {
  if (!file) return "Berkas PDF, DOCX, atau XLSX wajib diunggah";
  const lower = file.name.toLowerCase();
  const okExt =
    lower.endsWith(".pdf") || lower.endsWith(".docx") || lower.endsWith(".doc") || lower.endsWith(".xlsx");
  if (!okExt) return FILE_FORMAT_HINT;
  if (file.type && !knowledgeMime.has(file.type)) return FILE_FORMAT_HINT;
  if (file.size === 0) return "Berkas kosong";
  if (file.size > KNOWLEDGE_MAX_BYTES) return "Ukuran berkas maksimal 10 MB";
  return null;
}

/** Entry title for a bulk-uploaded file: its name without the extension. */
export function knowledgeTitleFromFile(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, "").trim() || fileName.trim() || "Dokumen";
  return base.slice(0, 120);
}

export function knowledgeFilePath(userId: string, fileName: string): string {
  const safe = fileName.replace(/[^\w.\-()+ ]+/g, "_").slice(-180);
  return `${userId}/${crypto.randomUUID()}-${safe}`;
}

export function extractedTextJson(text: string): { text_content: string } {
  return { text_content: text };
}
