import { createFileRoute, Link } from "@tanstack/react-router";

import { Avatar, Icon, MenteeShell, pageHead } from "@/components/mentoo/ui";

export const Route = createFileRoute("/mentee/profil")({
  head: () => pageHead("Profil – Mentoo", "Profil mentee kamu di Mentoo."),
  component: Profil,
});

const rows = [
  ["user", "Nama sapaan:", "Ndre"],
  ["chat", "Gaya penjelasan:", "-"],
  ["book", "Minat bidang:", "KedokteranPerkapalanTransportasiFisika"],
] as const;

function Profil() {
  return (
    <MenteeShell on="/mentee/profil">
      <h3 className="pt" style={{ fontSize: 24, marginBottom: 16 }}>
        Profil
      </h3>
      <div className="card" style={{ padding: 24 }}>
        <div className="row" style={{ gap: 16 }}>
          <Avatar text="N" style={{ width: 64, height: 64, fontSize: 24 }} />
          <div>
            <b style={{ fontSize: 17 }}>Andre</b>
            <div className="m">AndreParvian@gmail.com</div>
          </div>
        </div>
        {rows.map((r) => (
          <div className="row sm" style={{ marginTop: 16, gap: 8 }} key={r[1]}>
            <span className="m">
              <Icon name={r[0]} />
            </span>
            <span className="m">{r[1]}</span>
            <b style={{ fontWeight: 500 }}>{r[2]}</b>
          </div>
        ))}
      </div>
      <Link
        className="btn red"
        style={{ width: "100%", marginTop: 16, background: "#fcfcfd" }}
        to="/"
      >
        <Icon name="out" /> Keluar
      </Link>
    </MenteeShell>
  );
}
