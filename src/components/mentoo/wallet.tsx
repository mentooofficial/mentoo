import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import { Icon } from "@/components/mentoo/ui";
import { fetchWalletBalance, formatCoins, walletQueryKey } from "@/lib/coins";

export function WalletCard({ userId }: { userId: string }) {
  const wallet = useQuery({
    queryKey: walletQueryKey(userId),
    queryFn: () => fetchWalletBalance(userId),
  });

  return (
    <div className="wallet" style={{ marginBottom: 16 }}>
      <span style={{ color: "var(--o)" }}>
        <Icon name="star" />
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
