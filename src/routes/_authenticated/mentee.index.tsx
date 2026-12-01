import { createFileRoute, Link } from "@tanstack/react-router";

import { useMenteeProfile } from "@/components/mentoo/mentee-profile";
import { Avatar, Icon, MenteeShell, Verified, mentors, pageHead } from "@/components/mentoo/ui";

export const Route = createFileRoute("/_authenticated/mentee/")({
  head: () =>
    pageHead("Beranda Mentee – Mentoo", "Temukan mentor terbaik untuk kariermu di Mentoo."),
  component: MenteeHome,
});

function MenteeHome() {
  const profile = useMenteeProfile();
  const firstName = profile.name.split(/\s+/)[0] ?? profile.name;
  return (
    <MenteeShell on="/mentee">
      <div className="brand">
        <b>Mentoo</b>
        <span className="m sm">Connect · Grow · Succeed</span>
      </div>
      <div className="ban">
        <div>Halo, {firstName} ! 👋</div>
        <h2>Temukan Mentor Terbaik untuk Karirmu</h2>
        <Link className="btn" to="/mentee/cari">
          <Icon name="search" /> Cari Mentor
        </Link>
      </div>
      <div className="h">
        <b>Mentor Saya</b>
        <Link to="/mentee/cari">Lihat Semua →</Link>
      </div>
      <div
        className="card m"
        style={{
          padding: 18,
          textAlign: "center",
          border: "1px solid var(--l)",
          boxShadow: "none",
        }}
      >
        Belum ada mentor. Cari mentor AI yang sesuai untukmu!
      </div>
      <div className="h">
        <b>Mentor untuk Kamu</b>
        <Link to="/mentee/cari">Lihat Semua →</Link>
      </div>
      <div className="hs">
        {mentors.map((m) => (
          <div className="card mc" key={m.n}>
            <Avatar text={m.text} variant={m.variant} />
            <div className="b" style={{ color: "var(--o)" }}>
              ★ <span style={{ color: "var(--t)" }}>0.0</span>
            </div>
            <div className="row b" style={{ justifyContent: "center", gap: 4 }}>
              {m.n} <Verified />
            </div>
            <div className="m sm">{m.s}</div>
            <div className="m sm">
              <Icon name="bld" size={12} /> {m.u}
            </div>
            <div className="m sm" style={{ marginBottom: 10 }}>
              0 · {m.m} mentee
            </div>
            <Link className="btn" style={{ width: "100%" }} to="/mentee/chat">
              Chat
            </Link>
          </div>
        ))}
      </div>
    </MenteeShell>
  );
}
