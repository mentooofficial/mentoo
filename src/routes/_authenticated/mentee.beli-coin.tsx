import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import { Icon, LoadFailed, MenteeShell, pageHead } from "@/components/mentoo/ui";
import {
  COIN_PACKAGES,
  PAYMENT_METHODS,
  coinPackage,
  coinPurchaseError,
  confirmCoinPurchase,
  fetchWalletBalance,
  formatCoins,
  formatPriceButton,
  walletQueryKey,
  type CoinPackageId,
  type PaymentMethodId,
} from "@/lib/coins";

export const Route = createFileRoute("/_authenticated/mentee/beli-coin")({
  validateSearch: (search: Record<string, unknown>): { paket?: CoinPackageId } => {
    const paket = search["paket"];
    return typeof paket === "string" && coinPackage(paket) ? { paket: paket as CoinPackageId } : {};
  },
  head: () => pageHead("Beli Coin – Mentoo", "Konfirmasi pembelian coin untuk wallet Mentoo."),
  component: BeliCoin,
});

function BeliCoin() {
  const { user } = Route.useRouteContext();
  const { paket } = Route.useSearch();
  const selected = coinPackage(paket);
  const queryClient = useQueryClient();
  const [method, setMethod] = useState<PaymentMethodId | null>(null);
  const [done, setDone] = useState<{ balance: number; coins: number } | null>(null);

  const wallet = useQuery({
    queryKey: walletQueryKey(user.id),
    queryFn: () => fetchWalletBalance(user.id),
  });

  const buy = useMutation({
    mutationFn: async () => {
      if (!selected) throw new Error("Pilih paket coin dulu.");
      if (!method) throw new Error("Pilih metode pembayaran dulu.");
      return confirmCoinPurchase(selected.id, method);
    },
    onSuccess: async (balance) => {
      if (!selected) return;
      setDone({ balance, coins: selected.coins });
      await queryClient.invalidateQueries({ queryKey: walletQueryKey(user.id) });
    },
  });

  return (
    <MenteeShell on="/mentee/profil">
      <Link to="/mentee" className="row m sm" style={{ gap: 6, marginBottom: 10 }}>
        <Icon name="l" size={14} /> Kembali
      </Link>
      <h3 className="pt" style={{ fontSize: 24 }}>
        Pembayaran Coin
      </h3>

      <div className="wallet" style={{ marginTop: 12, marginBottom: 16 }}>
        <span className="wallet-ic" aria-hidden>
          <Icon name="wallet" />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="m sm">Saldo wallet saat ini</div>
          {wallet.isPending ? (
            <b>—</b>
          ) : wallet.isError ? (
            <span className="er">Belum bisa dimuat</span>
          ) : (
            <b>{formatCoins(wallet.data)}</b>
          )}
        </div>
      </div>

      {done ? (
        <div className="card" style={{ padding: 22 }} role="status">
          <b style={{ fontSize: 18 }}>Pembelian berhasil</b>
          <p className="m" style={{ margin: "8px 0 14px" }}>
            +{formatCoins(done.coins)} ditambahkan ke wallet. Saldo sekarang{" "}
            <b style={{ color: "var(--t)" }}>{formatCoins(done.balance)}</b>.
          </p>
          <div className="row" style={{ gap: 10 }}>
            <Link className="btn" style={{ flex: 1 }} to="/mentee">
              Ke Beranda
            </Link>
            <Link className="btn out" style={{ flex: 1 }} to="/mentee/profil">
              Lihat Profil
            </Link>
          </div>
        </div>
      ) : !selected ? (
        <div className="card" style={{ padding: 20 }}>
          <b>Pilih paket coin</b>
          <div className="g3 price-grid" style={{ marginTop: 14 }}>
            {COIN_PACKAGES.map((p) => (
              <Link
                key={p.id}
                to="/mentee/beli-coin"
                search={{ paket: p.id }}
                className={`card price ${p.pop ? "pop" : ""}`}
                style={{ textDecoration: "none", color: "inherit" }}
              >
                <div className="coin-amt">
                  {p.coins} <span>coin</span>
                </div>
                <ul>
                  <li>
                    <Icon name="chk" />
                    {p.duration}
                  </li>
                </ul>
                <div className="btn" style={{ width: "100%", marginTop: 12 }}>
                  {formatPriceButton(p.priceIdr)}
                </div>
              </Link>
            ))}
          </div>
        </div>
      ) : (
        <form
          className="card"
          style={{ padding: 20 }}
          onSubmit={(e) => {
            e.preventDefault();
            buy.mutate();
          }}
        >
          <b>Ringkasan paket</b>
          <div
            className="row sp"
            style={{
              marginTop: 12,
              padding: 14,
              borderRadius: 12,
              background: selected.pop ? "var(--bl)" : "#f8fafc",
              border: "1px solid var(--l)",
            }}
          >
            <div>
              <div className="coin-amt" style={{ fontSize: 36 }}>
                {selected.coins} <span>coin</span>
              </div>
              <div className="m sm">{selected.duration}</div>
              <div className="m sm">{selected.note}</div>
            </div>
            <b style={{ fontSize: 18 }}>{formatPriceButton(selected.priceIdr)}</b>
          </div>

          <b style={{ display: "block", marginTop: 18 }}>Metode pembayaran</b>
          <p className="m sm" style={{ margin: "4px 0 10px" }}>
            Dummy — tidak ada transfer sungguhan. Pilih satu, lalu konfirmasi.
          </p>
          <div role="radiogroup" aria-label="Metode pembayaran">
            {PAYMENT_METHODS.map((m) => {
              const on = method === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  className="row"
                  style={{
                    width: "100%",
                    textAlign: "left",
                    gap: 12,
                    padding: "12px 14px",
                    marginBottom: 8,
                    borderRadius: 12,
                    border: on ? "2px solid var(--b)" : "1px solid var(--l)",
                    background: on ? "var(--bl)" : "#fff",
                    cursor: "pointer",
                  }}
                  onClick={() => setMethod(m.id)}
                >
                  <span
                    aria-hidden
                    style={{
                      width: 18,
                      height: 18,
                      borderRadius: "50%",
                      border: on ? "5px solid var(--b)" : "2px solid #9ca3af",
                      flex: "none",
                    }}
                  />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <b className="sm" style={{ display: "block" }}>
                      {m.label}
                    </b>
                    <span className="m sm">{m.hint}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {buy.isError && (
            <div className="er" role="alert">
              {coinPurchaseError(buy.error)}
            </div>
          )}

          <button className="btn" type="submit" disabled={buy.isPending || !method} style={{ width: "100%", marginTop: 14 }}>
            {buy.isPending ? "Memproses..." : `Konfirmasi · ${formatPriceButton(selected.priceIdr)}`}
          </button>
          <Link className="btn out" to="/mentee/beli-coin" style={{ width: "100%", marginTop: 8, display: "block", textAlign: "center" }}>
            Ganti paket
          </Link>
        </form>
      )}

      {wallet.isError ? (
        <div style={{ marginTop: 12 }}>
          <LoadFailed onRetry={() => void wallet.refetch()} />
        </div>
      ) : null}
    </MenteeShell>
  );
}
