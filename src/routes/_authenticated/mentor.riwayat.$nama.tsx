import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import { MentorShell, sampleHistory } from "@/components/mentoo/mentor";
import { Avatar, Icon, pageHead } from "@/components/mentoo/ui";

export const Route = createFileRoute("/_authenticated/mentor/riwayat/$nama")({
  head: () => pageHead("Detail Percakapan – Mentoo", "Detail percakapan mentee dengan Mentor-Twin Anda."),
  component: RiwayatDetail,
});

function RiwayatDetail() {
  const { nama } = Route.useParams();
  const [open, setOpen] = useState(false);
  const entry = sampleHistory.find((r) => r[0].toLowerCase() === nama);
  const back = (
    <Link
      className="av"
      to="/mentor/riwayat"
      aria-label="Kembali ke Riwayat Percakapan"
      style={{ background: "#f1f3f5", color: "var(--t)", width: 38, height: 38 }}
    >
      <Icon name="l" />
    </Link>
  );
  if (!entry) {
    return (
      <MentorShell on="/mentor">
        <div className="row" style={{ marginBottom: 18 }}>
          {back}
          <b style={{ fontSize: 20 }}>Percakapan tidak ditemukan</b>
        </div>
      </MentorShell>
    );
  }
  const [name, sesi, pesan] = entry;
  return (
    <MentorShell on="/mentor">
      <div className="row" style={{ marginBottom: 18 }}>
        {back}
        <Avatar text={name.charAt(0).toUpperCase()} />
        <div>
          <b style={{ fontSize: 20 }}>{name}</b>
          <div className="m sm">
            {sesi} sesi · {pesan} pesan
          </div>
        </div>
      </div>
      <div className="card" style={{ padding: "14px 16px" }}>
        <a
          className="row sp"
          role="button"
          tabIndex={0}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          onKeyDown={(e) => {
            if (e.key === "Enter") setOpen(!open);
          }}
        >
          <div>
            <b>Gimana cara fokus belajar Startup, System Informas</b>
            <div className="m sm">2 pesan</div>
          </div>
          <span className="m">
            <Icon name={open ? "u" : "d"} />
          </span>
        </a>
        {open && (
          <div style={{ borderTop: "1px solid var(--l)", marginTop: 12, paddingTop: 6 }}>
            <div className="msg me">Gimana cara fokus belajar Startup, System Informasi?</div>
            <div className="msg">
              Mulai dengan satu target kecil: validasi masalah dulu, lalu pelajari sistemnya sambil
              membangun prototipe sederhana. Santai, step by step ya!
            </div>
          </div>
        )}
      </div>
    </MentorShell>
  );
}
