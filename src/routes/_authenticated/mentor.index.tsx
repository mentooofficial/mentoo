import { createFileRoute, Link } from "@tanstack/react-router";

import { MentorShell } from "@/components/mentoo/mentor";
import { Icon, pageHead, type IconName } from "@/components/mentoo/ui";

export const Route = createFileRoute("/_authenticated/mentor/")({
  head: () => pageHead("Insight Mentor – Mentoo", "Ringkasan aktivitas Mentor-Twin Anda di Mentoo."),
  component: Insight,
});

const stats: [IconName, string, string, string?][] = [
  ["chat", "16", "Total Chat"],
  ["users", "7", "Unique Mentees", "#f97316"],
  ["tr", "2.0", "Avg Chat/Session", "#16a34a"],
  ["star", "0.0", "Rating", "#f97316"],
];
const sessions = [2, 2, 2, 0, 6, 2, 2, 0];

function Insight() {
  return (
    <MentorShell on="/mentor">
      <div className="g3" style={{ gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        <Link className="qa" to="/mentor/vault">
          <div className="ic">
            <Icon name="db" />
          </div>
          <span style={{ flex: 1 }}>Twin Vault</span>
          <Icon name="r" />
        </Link>
        <Link className="qa o" to="/mentor/riwayat">
          <div className="ic">
            <Icon name="hist" />
          </div>
          <span style={{ flex: 1 }}>Riwayat Chat</span>
          <Icon name="r" />
        </Link>
      </div>
      <h3 style={{ margin: "22px 0 12px", fontSize: 17 }}>Insight</h3>
      <div className="stats">
        {stats.map(([icon, value, label, color]) => (
          <div className="card st" key={label}>
            <div className="ic" {...(color ? { style: { color } } : {})}>
              <Icon name={icon} />
            </div>
            <div>
              <b>{value}</b>
              <span>{label}</span>
            </div>
          </div>
        ))}
      </div>
      <div className="card" style={{ padding: 24, marginTop: 18 }}>
        <div className="m b sm" style={{ marginBottom: 12 }}>
          Chat per Session
        </div>
        <div className="bars" style={{ height: 170 }}>
          {sessions.map((v, n) => (
            <i key={n} style={{ height: `${v * 12.5}%`, ...(v ? {} : { background: "none" }) }} />
          ))}
        </div>
        <div className="lbl">
          {sessions.map((_, n) => (
            <span key={n}>#{n + 1}</span>
          ))}
        </div>
      </div>
    </MentorShell>
  );
}
