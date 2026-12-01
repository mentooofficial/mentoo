import { Link } from "@tanstack/react-router";
import type { CSSProperties, ReactNode } from "react";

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
} as const;

export type IconName = keyof typeof P;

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

export function Avatar({
  text = "",
  variant = "",
  style,
}: {
  text?: string;
  variant?: string;
  style?: CSSProperties;
}) {
  return (
    <div className={`av ${variant}`} {...(style ? { style } : {})}>
      {text}
    </div>
  );
}

export const mentors = [
  { n: "Anisah", s: "System Informasi", u: "ITS", m: 1, text: "A", variant: "" },
  {
    n: "Ir, Achmad ...",
    s: "Startup, Teknologi Informasi, System Informasi",
    u: "ITS",
    m: 28,
    text: "",
    variant: "p1",
  },
  {
    n: "Ikky",
    s: "Startup, System Informasi, Kecerdasan Artifisial/AI",
    u: "Universitas Surabaya",
    m: 9,
    text: "",
    variant: "p2",
  },
];

const tabs = [
  { to: "/mentee", icon: "home", label: "Home" },
  { to: "/mentee/cari", icon: "search", label: "Mentor" },
  { to: "/mentee/chat", icon: "chat", label: "Chat" },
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
