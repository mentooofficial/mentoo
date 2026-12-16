/** Privacy policy version stored on mentor_users.privacy_version when agreed. */
export const MENTOR_PRIVACY_VERSION = "v1";

/** Year-2 extension fee (policy note only — no payment UI yet). */
export const MENTOR_YEAR2_RENEWAL_COINS = 3000;

export const MENTOR_PRIVACY_TITLE = "Kebijakan Privasi & Ketentuan Mentor Mentoo";

export const MENTOR_PRIVACY_SECTIONS: { heading: string; body: string }[] = [
  {
    heading: "1. Data & Twin Vault",
    body: "Data profil, CV, dan dokumen Twin Vault yang Anda unggah dipakai untuk membangun Mentor-Twin dan menampilkan profil kepada mentee yang relevan. Mentoo tidak menjual data pribadi Anda ke pihak ketiga di luar operasional platform.",
  },
  {
    heading: "2. Verifikasi admin",
    body: "Pengajuan profil Anda telah disetujui admin. Langkah berikutnya adalah menyetujui kebijakan ini agar Twin Vault, Profil, dan Mentor-Twin dapat digunakan.",
  },
  {
    heading: "3. Bagi hasil coin mentee",
    body: "Ketika mentee memakai coin untuk unlock mentor atau chat, 30% dari coin tersebut masuk ke wallet mentor dan 70% ke wallet admin Mentoo. Pembagian memakai pembulatan ke bawah untuk bagian mentor pada transaksi kecil (mis. 1 coin chat).",
  },
  {
    heading: "4. Perpanjangan tahun kedua",
    body: `Pada tahun kedua dan seterusnya, perpanjangan penggunaan Mentor-Twin dikenakan biaya ${MENTOR_YEAR2_RENEWAL_COINS} coin dari wallet mentor. Ketentuan pembayaran perpanjangan akan diaktifkan kemudian; saat ini hanya dicatat dalam kebijakan ini.`,
  },
  {
    heading: "5. Persetujuan",
    body: "Dengan mencentang kotak persetujuan, Anda menyatakan telah membaca dan menyetujui kebijakan ini sebagai syarat mengaktifkan Mentor-Twin setelah verifikasi admin.",
  },
];

export function hasAcceptedMentorPrivacy(mentor: {
  privacy_accepted_at?: string | null;
  privacy_version?: string | null;
}): boolean {
  return Boolean(mentor.privacy_accepted_at) && mentor.privacy_version === MENTOR_PRIVACY_VERSION;
}
