import { createFileRoute, Link } from "@tanstack/react-router";

import { MentorShell, sampleHistory } from "@/components/mentoo/mentor";
import { Avatar, Icon, pageHead } from "@/components/mentoo/ui";

export const Route = createFileRoute("/_authenticated/mentor/riwayat/")({
  head: () => pageHead("Riwayat Percakapan – Mentoo", "Riwayat percakapan mentee dengan Mentor-Twin Anda."),
  component: Riwayat,
});

function Riwayat() {
  return (
    <MentorShell on="/mentor">
      <div className="row" style={{ marginBottom: 18 }}>
        <Link
          className="av"
          to="/mentor"
          aria-label="Kembali ke Insight"
          style={{ background: "#f1f3f5", color: "var(--t)", width: 38, height: 38 }}
        >
          <Icon name="l" />
        </Link>
        <h3 className="pt" style={{ fontSize: 22 }}>
          Riwayat Percakapan
        </h3>
      </div>
      {sampleHistory.map(([name, sesi, pesan]) => (
        <Link
          className="card row"
          style={{ padding: "14px 16px", marginBottom: 14 }}
          key={name}
          to="/mentor/riwayat/$nama"
          params={{ nama: name.toLowerCase() }}
        >
          <Avatar text={name.charAt(0).toUpperCase()} />
          <div style={{ flex: 1 }}>
            <b>{name}</b>
            <div className="m sm">
              {sesi} sesi · {pesan} pesan
            </div>
          </div>
          <span className="m">
            <Icon name="r" />
          </span>
        </Link>
      ))}
    </MentorShell>
  );
}
