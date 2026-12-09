import { supabase } from "@/integrations/supabase/browser-client";

export const SIGNUP_BONUS_COINS = 100;

export type CoinPackageId = "c100" | "c300" | "c500";

export type CoinPackage = {
  id: CoinPackageId;
  coins: number;
  priceIdr: number;
  note: string;
  items: string[];
  /** Highlight this package on the landing page. */
  pop: boolean;
};

export const COIN_PACKAGES: readonly CoinPackage[] = [
  {
    id: "c100",
    coins: 100,
    priceIdr: 20_000,
    note: "Cocok untuk mulai",
    items: ["100 coin ke wallet", "Buka Mentor-Twin", "Chat sesuai kebutuhan"],
    pop: false,
  },
  {
    id: "c300",
    coins: 300,
    priceIdr: 80_000,
    note: "Paling dipilih",
    items: ["300 coin ke wallet", "Akses semua Mentor-Twin", "Prioritas respons"],
    pop: true,
  },
  {
    id: "c500",
    coins: 500,
    priceIdr: 150_000,
    note: "Untuk yang serius belajar",
    items: ["500 coin ke wallet", "Akses semua Mentor-Twin", "Prioritas respons", "Konsultasi lebih panjang"],
    pop: false,
  },
] as const;

export type PaymentMethodId = "transfer" | "ewallet" | "card" | "qris";

export const PAYMENT_METHODS: readonly { id: PaymentMethodId; label: string; hint: string }[] = [
  { id: "transfer", label: "Transfer Bank", hint: "Dummy — BCA / Mandiri / BRI" },
  { id: "ewallet", label: "E-Wallet", hint: "Dummy — GoPay / OVO / DANA" },
  { id: "card", label: "Kartu Kredit / Debit", hint: "Dummy — Visa / Mastercard" },
  { id: "qris", label: "QRIS", hint: "Dummy — scan kode QR" },
] as const;

export const walletQueryKey = (userId: string) => ["mentee", "wallet", userId] as const;

export function coinPackage(id: string | null | undefined): CoinPackage | null {
  return COIN_PACKAGES.find((p) => p.id === id) ?? null;
}

export function formatIdr(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatCoins(n: number): string {
  return `${new Intl.NumberFormat("id-ID").format(n)} coin`;
}

export async function fetchWalletBalance(userId: string): Promise<number> {
  const { data, error } = await supabase
    .from("mentee_users")
    .select("coins")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  return data?.coins ?? 0;
}

export async function confirmCoinPurchase(
  packageId: CoinPackageId,
  paymentMethod: PaymentMethodId,
): Promise<number> {
  const method = PAYMENT_METHODS.find((m) => m.id === paymentMethod);
  if (!method) throw new Error("Metode pembayaran tidak dikenal.");
  const { data, error } = await supabase.rpc("confirm_coin_purchase", {
    p_package_id: packageId,
    p_payment_method: method.label,
  });
  if (error) throw error;
  return typeof data === "number" ? data : Number(data);
}

export function coinPurchaseError(err: unknown): string {
  const msg =
    err instanceof Error
      ? err.message
      : err && typeof err === "object" && typeof (err as { message?: unknown }).message === "string"
        ? (err as { message: string }).message
        : "";
  if (/not_authenticated/i.test(msg)) return "Masuk dulu untuk membeli coin.";
  if (/not_a_mentee/i.test(msg)) return "Hanya akun mentee terdaftar yang bisa membeli coin.";
  if (/invalid_package/i.test(msg)) return "Paket coin tidak dikenal.";
  if (/payment_method_required/i.test(msg)) return "Pilih metode pembayaran dulu.";
  if (/PGRST20[25]|42P01|Could not find|schema cache|does not exist|coins/i.test(msg)) {
    return "Fitur coin belum aktif di database. Jalankan sql/coin_wallet.sql di Supabase SQL Editor.";
  }
  return msg || "Pembelian belum berhasil. Periksa koneksi lalu coba lagi.";
}
