import { createFileRoute, Link } from "@tanstack/react-router";

import { Avatar, Icon, MenteeShell, Verified, mentors, pageHead } from "@/components/mentoo/ui";

export const Route = createFileRoute("/_authenticated/mentee/cari")({
  head: () => pageHead("Cari Mentor – Mentoo", "Jelajahi dan pilih Mentor-Twin yang cocok untukmu."),
  component: CariMentor,
});

function CariMentor() {
  return (
    <MenteeShell on="/mentee/cari">
      <h3 className="pt" style={{ fontSize: 24, marginBottom: 16 }}>
        Cari Mentor
      </h3>
      <div
        className="card row"
        style={{ padding: "12px 16px", marginBottom: 16, color: "var(--m)" }}
      >
        <Icon name="search" />
        <input
          className="in"
          style={{ border: 0, padding: 0 }}
          placeholder="Cari mentor..."
          aria-label="Cari mentor"
        />
      </div>
      {mentors.map((m) => (
        <div className="card ml" key={m.n}>
          <Avatar text={m.text} variant={m.variant} />
          <div>
            <div className="row b" style={{ gap: 5, fontSize: 15 }}>
              {m.n} <Verified />
            </div>
            <div className="m">{m.s}</div>
            <div className="m sm">
              <Icon name="bld" size={12} /> {m.u}
            </div>
            <div className="m sm">
              <span style={{ color: "var(--o)" }}>★</span> 0.0 (0) &nbsp;{" "}
              <Icon name="users" size={12} /> {m.m} mentee
            </div>
            <div className="fire">
              <Icon name="fire" /> Twin Ready
            </div>
          </div>
          <Link className="btn cb" to="/mentee/chat">
            Chat
          </Link>
        </div>
      ))}
    </MenteeShell>
  );
}
