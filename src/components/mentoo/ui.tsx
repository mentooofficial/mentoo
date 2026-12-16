import { Link } from "@tanstack/react-router";
import { useState, type CSSProperties, type ReactNode } from "react";

// Icon paths copied from the supplied Mentoo HTML.
const P = {
  home: "M3 10l9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5",
  chat: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z",
  user: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  users:
    "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
  db: "M12 8c4.4 0 8-1.3 8-3s-3.6-3-8-3-8 1.3-8 3 3.6 3 8 3zM4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
  out: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9",
  star: "M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z",
  wallet:
    "M20 7H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2zM16 14h2M2 7l2.5-3.2A2 2 0 0 1 6.1 3h11.8a2 2 0 0 1 1.6.8L22 7",
  chk: "M20 6L9 17l-5-5",
  bld: "M4 21V3h10v18M14 9h6v12M8 7h2M8 11h2M8 15h2",
  l: "M19 12H5M12 19l-7-7 7-7",
  ar: "M5 12h14M12 5l7 7-7 7",
  send: "M22 2L11 13M22 2l-7 20-4-9-9-4z",
  clip: "M21 12.8l-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.6a1.8 1.8 0 0 1-2.6-2.6l7.9-7.9",
  spk: "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z",
  tr: "M23 6l-9.5 9.5-5-5L1 18M17 6h6v6",
  fire: "M12 22a7 7 0 0 0 7-7c0-4-3-6-4-10-3 2-4 5-4 7-2-1-2-3-2-4-2 2-4 5-4 7a7 7 0 0 0 7 7z",
  menu: "M3 6h18M3 12h18M3 18h18",
  cyc: "M23 4v6h-6M1 20v-6h6M3.5 9A9 9 0 0 1 18 5.6L23 10M1 14l5 4.4A9 9 0 0 0 20.5 15",
  moon: "M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z",
  clk: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2",
  x: "M18 6L6 18M6 6l12 12",
  book: "M2 4h7a3 3 0 0 1 3 3v14a2 2 0 0 0-2-2H2zM22 4h-7a3 3 0 0 0-3 3v14a2 2 0 0 1 2-2h8z",
  hist: "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l4 2",
  edit: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z",
  trash: "M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6",
  r: "M9 18l6-6-6-6",
  d: "M6 9l6 6 6-6",
  u: "M18 15l-6-6-6 6",
  plus: "M12 5v14M5 12h14",
  save: "M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2zM17 21v-8H7v8M7 3v5h8",
  file: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h8",
  mail: "M4 4h16v16H4zM22 6l-10 7L2 6",
  ph: "M22 17v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 2 4.2 2 2 0 0 1 4 2h3l2 5-2.5 1.5a16 16 0 0 0 7 7L15 13l5 2z",
  up: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12",
  grid: "M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z",
  bot: "M5 8h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM12 8V4M9 14h.01M15 14h.01",
  eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  eyeoff:
    "M9.9 4.2A9.5 9.5 0 0 1 12 4c6.5 0 10 8 10 8a18 18 0 0 1-2.2 3.2M6.6 6.5C3.9 8.5 2 12 2 12s3.5 8 10 8a9.4 9.4 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2M2 2l20 20",
  ck2: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM8 12l3 3 5-6",
} as const;

export type IconName = keyof typeof P;

/** Mentoo mark from public/mentoo-logo.png (same asset as the favicon). */
export function MentooLogo({
  size = 30,
  withWordmark = true,
  className,
}: {
  size?: number;
  withWordmark?: boolean;
  className?: string;
}) {
  return (
    <span className={className ?? "logo"} style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
      <img
        src="/mentoo-logo.png"
        alt=""
        width={size}
        height={size}
        style={{ width: size, height: size, borderRadius: 8, objectFit: "cover", flex: "none", display: "block" }}
      />
      {withWordmark ? <b style={{ fontWeight: 800, lineHeight: 1 }}>Mentoo</b> : null}
    </span>
  );
}

export function Icon({ name, size }: { name: IconName; size?: number }) {
  return (
    <svg
      className="i"
      viewBox="0 0 24 24"
      aria-hidden="true"
      {...(size ? { style: { width: size, height: size } } : {})}
    >
      <path d={P[name]} />
    </svg>
  );
}

export function Verified() {
  return (
    <svg className="i vf" viewBox="0 0 24 24" aria-label="Terverifikasi">
      <circle cx="12" cy="12" r="11" stroke="none" />
      <path d="M7 12.5l3.2 3.2L17 9" stroke="#fff" strokeWidth="2.5" fill="none" />
    </svg>
  );
}

// Nama bot untuk ditampilkan: bila data lama menyimpan email, pakai bagian namanya.
export function mentorDisplayName(name: string): string {
  const t = name.trim();
  if (/^[^@\s]+@[^@\s]+$/.test(t)) {
    const local = t.split("@")[0]?.trim();
    if (local) return local;
  }
  return t || "Mentor";
}

export function Avatar({
  text = "",
  variant = "",
  style,
  src,
}: {
  text?: string;
  variant?: string;
  style?: CSSProperties;
  /** Profile photo URL; falls back to the initial when missing or broken. */
  src?: string | null | undefined;
}) {
  const [broken, setBroken] = useState<string | null>(null);
  const photo = src && src !== broken ? src : null;
  return (
    <div
      className={`av ${variant}`}
      style={photo ? { overflow: "hidden", ...style } : style}
    >
      {photo ? (
        <img
          src={photo}
          alt=""
          onError={() => setBroken(photo)}
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
        />
      ) : (
        text
      )}
    </div>
  );
}

const tabs = [
  { to: "/mentee", icon: "home", label: "Home" },
  { to: "/mentee/cari", icon: "search", label: "Mentor" },
  { to: "/mentee/profil", icon: "user", label: "Profil" },
] as const;

export function MenteeShell({ on, children }: { on: (typeof tabs)[number]["to"]; children: ReactNode }) {
  return (
    <div className="mentoo">
      <div className="mob">{children}</div>
      <nav className="bn">
        {tabs.map((t) => (
          <Link key={t.to} to={t.to} className={t.to === on ? "on" : ""}>
            <Icon name={t.icon} />
            {t.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

export function pageHead(title: string, description: string) {
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  };
}

// Shown when a signed-in user's saved data could not be loaded.
export function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="mentoo">
      <div className="mob">
        <div className="card of" role="alert">
          <b>Data belum bisa dimuat.</b>
          <p className="m" style={{ margin: "4px 0 14px" }}>
            Periksa koneksi lalu coba lagi.
          </p>
          <button className="btn" type="button" onClick={onRetry}>
            Coba lagi
          </button>
        </div>
      </div>
    </div>
  );
}
