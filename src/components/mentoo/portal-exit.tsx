import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { Icon } from "@/components/mentoo/ui";
import { supabase } from "@/integrations/supabase/browser-client";
import { clearAdminLogin } from "@/lib/admin-access";

type Tujuan = "mentor" | "admin" | undefined;

// Keluar dari akun lalu kembali ke halaman masuk portal yang sama.
export function useSignOut(tujuan?: Tujuan) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    clearAdminLogin();
    await supabase.auth.signOut();
    await navigate({
      to: "/auth",
      search: tujuan ? { tujuan } : { mode: "masuk" },
      replace: true,
    });
  };
}

// Dialog konfirmasi sebelum keluar dari akun.
function ConfirmSignOut({ tujuan, onCancel }: { tujuan: Tujuan; onCancel: () => void }) {
  const signOut = useSignOut(tujuan);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !busy) onCancel();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onCancel]);

  async function confirm() {
    setBusy(true);
    try {
      await signOut();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="ov on" style={{ zIndex: 40 }} onClick={() => !busy && onCancel()} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="signout-title"
        className="card"
        style={{
          position: "fixed",
          zIndex: 50,
          left: "50%",
          top: "50%",
          transform: "translate(-50%, -50%)",
          width: "min(360px, calc(100vw - 32px))",
          padding: 22,
          textAlign: "left",
        }}
      >
        <b id="signout-title" style={{ fontSize: 17 }}>
          Keluar dari akun?
        </b>
        <p className="m" style={{ margin: "8px 0 16px" }}>
          Kamu akan keluar dari akun ini dan perlu masuk lagi dengan email dan kata sandi untuk
          melanjutkan.
        </p>
        <div className="row" style={{ gap: 10 }}>
          <button type="button" className="btn out" style={{ flex: 1 }} disabled={busy} onClick={onCancel}>
            Batal
          </button>
          <button type="button" className="btn" style={{ flex: 1 }} disabled={busy} onClick={() => void confirm()}>
            {busy ? "Keluar..." : "Ya, Keluar"}
          </button>
        </div>
      </div>
    </>
  );
}

/**
 * Dua pilihan di setiap portal:
 *  - "Halaman Utama": langsung kembali ke beranda tanpa konfirmasi.
 *  - "Keluar": meminta konfirmasi dulu sebelum keluar dari akun.
 * layout "side" untuk sidebar (mentor/admin), "block" untuk halaman biasa.
 */
export function PortalExit({ layout, tujuan }: { layout: "side" | "block"; tujuan?: Tujuan }) {
  const [confirming, setConfirming] = useState(false);
  // Leaving the admin portal ends the admin visit: opening it again asks for sign-in.
  const leave = () => {
    if (tujuan === "admin") clearAdminLogin();
  };

  return (
    <>
      {layout === "side" ? (
        <>
          <Link to="/" className="nv" aria-label="Halaman Utama" onClick={leave}>
            <Icon name="home" />
            <span>Halaman Utama</span>
          </Link>
          <button
            type="button"
            className="nv"
            style={{ color: "#dc2626" }}
            aria-label="Keluar"
            onClick={() => setConfirming(true)}
          >
            <Icon name="out" />
            <span>Keluar</span>
          </button>
        </>
      ) : (
        <div className="row" style={{ gap: 10, marginTop: 16 }}>
          <Link to="/" className="btn out" style={{ flex: 1 }} onClick={leave}>
            <Icon name="home" /> Halaman Utama
          </Link>
          <button
            type="button"
            className="btn"
            style={{ flex: 1, background: "#dc2626" }}
            onClick={() => setConfirming(true)}
          >
            <Icon name="out" /> Keluar
          </button>
        </div>
      )}
      {confirming ? <ConfirmSignOut tujuan={tujuan} onCancel={() => setConfirming(false)} /> : null}
    </>
  );
}
