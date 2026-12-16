import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import { Brand } from "@/components/mentoo/mentee-profile";
import { Icon } from "@/components/mentoo/ui";
import { fetchWalletBalance, formatCoins, walletQueryKey } from "@/lib/coins";

/** Compact wallet chip for the mentee top bar (icon + coin amount). */
export function WalletChip({ userId }: { userId: string }) {
  const wallet = useQuery({
    queryKey: walletQueryKey(userId),
    queryFn: () => fetchWalletBalance(userId),
  });

  const amount = wallet.isPending
    ? "…"
    : wallet.isError
      ? "—"
      : new Intl.NumberFormat("id-ID").format(wallet.data ?? 0);

  return (
    <Link
      to="/mentee/beli-coin"
      className="wallet-chip"
      aria-label={
        wallet.isSuccess ? `Saldo wallet ${formatCoins(wallet.data)}` : "Saldo wallet"
      }
      title="Beli coin"
    >
      <span className="wallet-chip-ic" aria-hidden>
        <Icon name="wallet" size={16} />
      </span>
      <b>{amount}</b>
    </Link>
  );
}

/** Brand + wallet on one row (logo left, saldo top-right). */
export function MenteeTopBar({ userId }: { userId: string }) {
  return (
    <div className="mentee-top">
      <Brand />
      <WalletChip userId={userId} />
    </div>
  );
}

/** Full wallet card — used on the coin checkout page. */
export function WalletCard({ userId }: { userId: string }) {
  const wallet = useQuery({
    queryKey: walletQueryKey(userId),
    queryFn: () => fetchWalletBalance(userId),
  });

  return (
    <div className="wallet" style={{ marginBottom: 16 }}>
      <span className="wallet-ic" aria-hidden>
        <Icon name="wallet" />
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="m sm">Saldo wallet</div>
        {wallet.isPending ? (
          <b>—</b>
        ) : wallet.isError ? (
          <span className="er sm">Belum bisa dimuat</span>
        ) : (
          <b>{formatCoins(wallet.data)}</b>
        )}
      </div>
      <Link className="btn sm" to="/mentee/beli-coin">
        Beli Coin
      </Link>
    </div>
  );
}
