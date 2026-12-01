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

export const MIN_INTERESTS = 2;

export const menteeProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Nama wajib diisi")
    .max(100, "Nama maksimal 100 karakter"),
  email: z
    .string()
    .trim()
    .min(1, "Email wajib diisi")
    .max(255, "Email maksimal 255 karakter")
    .email("Format email tidak valid"),
  interests: z
    .array(z.string().refine((v) => allInterests.includes(v), "Pilihan tidak dikenal"))
    .min(MIN_INTERESTS, `Pilih minimal ${MIN_INTERESTS} minat bidang`),
});

export type MenteeProfile = z.infer<typeof menteeProfileSchema>;

const STORAGE_KEY = "mentoo.mentee-profile";

// This device remembers that the form was completed; the answers themselves are saved in the mentees table.
export function readStoredProfile(): MenteeProfile | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = menteeProfileSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function storeProfile(profile: MenteeProfile) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
}

export function clearStoredProfile() {
  window.localStorage.removeItem(STORAGE_KEY);
}
