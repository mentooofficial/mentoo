import { z } from "zod";

// Fields of interest, grouped as in the list the user supplied.
export const interestGroups = [
  {
    category: "Teknologi, Informasi & Data",
    items: [
      "Teknologi Informasi",
      "System Informasi",
      "Kecerdasan Artifisial/AI",
      "Statistika",
      "Matematika",
    ],
  },
  {
    category: "Rekayasa, Sains & Kebumian",
    items: [
      "Elektronika",
      "Mesin",
      "Perindustrian",
      "Perkapalan",
      "Kelautan",
      "Transportasi",
      "Sipil & Arsitektur",
      "Wilayah & Kota",
      "Geomatika",
      "Kebumian",
      "Kimia",
      "Fisika",
      "Biologi",
      "Pangan",
      "Pertanian",
    ],
  },
  {
    category: "Kesehatan & Ilmu Hayati",
    items: [
      "Kedokteran",
      "Kedokteran Gigi",
      "Kebidanan & Keperawatan",
      "Kesehatan Masyarakat",
      "Farmasi",
      "Gizi",
      "Biomedik",
      "Psikologi",
    ],
  },
  {
    category: "Bisnis, Hukum, Sosial & Pemerintahan",
    items: [
      "Startup",
      "Manajemen & Bisnis",
      "Ekonomi & Akuntansi",
      "Administrasi",
      "Kepemerintahan",
      "Hukum/Legal",
      "Sosial & Politik",
      "Hubungan Internasional",
    ],
  },
  {
    category: "Seni, Desain, Media & Gaya Hidup",
    items: [
      "Desain Kreatif",
      "Komunikasi",
      "Bahasa & Sastra",
      "Sejarah & Budaya",
      "Pariwisata",
      "Pertunjukan",
      "Busana",
      "Olah Raga",
    ],
  },
] as const;

const allInterests: readonly string[] = interestGroups.flatMap((g) => g.items);
const interestSet = new Set(allInterests);

export const MIN_INTERESTS = 2;

/** Keep only interest labels that still exist in the picker list. */
export function knownInterests(values: readonly string[] | null | undefined): string[] {
  if (!values?.length) return [];
  const out: string[] = [];
  for (const value of values) {
    const trimmed = value.trim();
    if (interestSet.has(trimmed) && !out.includes(trimmed)) out.push(trimmed);
  }
  return out;
}

const name = z.string().trim().min(1, "Nama wajib diisi").max(100, "Nama maksimal 100 karakter");
const email = z
  .string()
  .trim()
  .min(1, "Email wajib diisi")
  .max(255, "Email maksimal 255 karakter")
  .email("Format email tidak valid");
const interests = z
  .array(z.string().refine((v) => interestSet.has(v), "Pilihan tidak dikenal"))
  .min(MIN_INTERESTS, `Pilih minimal ${MIN_INTERESTS} minat bidang`);

export const MIN_PASSWORD = 8;

// What a mentee's saved data must contain before the mentee screens open.
export const menteeProfileSchema = z.object({ name, email, interests });

export type MenteeProfile = z.infer<typeof menteeProfileSchema>;

/** Soft gate for rows already in the DB (ignores unknown legacy interest labels). */
export function parseStoredMenteeProfile(input: {
  name: string;
  email: string;
  interests: readonly string[] | null | undefined;
}): MenteeProfile | null {
  const parsed = menteeProfileSchema.safeParse({
    name: input.name,
    email: input.email,
    interests: knownInterests(input.interests),
  });
  return parsed.success ? parsed.data : null;
}

export function metadataInterests(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return knownInterests(raw.map((v) => String(v)));
}

export const signUpSchema = z.object({
  name,
  email,
  password: z
    .string()
    .min(MIN_PASSWORD, `Kata sandi minimal ${MIN_PASSWORD} karakter`)
    .max(72, "Kata sandi maksimal 72 karakter"),
  interests,
});

export const signInSchema = z.object({
  email,
  password: z.string().min(1, "Kata sandi wajib diisi").max(72, "Kata sandi maksimal 72 karakter"),
});

// First message per field, for showing under that field.
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
