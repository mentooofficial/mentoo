import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import { Icon, Verified, pageHead } from "@/components/mentoo/ui";

export const Route = createFileRoute("/_authenticated/mentee/chat")({
  head: () => pageHead("Chat – Mentoo", "Mulai percakapan dengan Mentor-Twin kamu."),
  component: Chat,
});

const suggestions = [
  "Pak, saya bingung harus mulai dari mana di Startup, Teknologi Informasi, System Informasi.",
  "Saya lagi stuck, bisa bantu?",
  "Gimana cara fokus belajar Startup, Teknologi Informasi, System Informasi?",
];

function Chat() {
  // Display only: opens and closes the side panel. Sending messages is not wired yet.
  const [drawer, setDrawer] = useState(false);
  const on = drawer ? "on" : "";

  return (
    <div className="mentoo">
      <div className="chat">
        <header>
          <a
            role="button"
            aria-label="Buka menu"
            style={{ cursor: "pointer" }}
            onClick={() => setDrawer(true)}
          >
            <Icon name="menu" />
          </a>
          <span className="av p1" style={{ width: 36, height: 36 }} />
          <div>
            <div className="row b" style={{ gap: 5 }}>
              Ir, Achmad ... <Verified />
            </div>
            <div className="m sm">Startup, Teknologi Informasi</div>
          </div>
        </header>
        <div className="body">
          <div className="box">
            <div style={{ textAlign: "center", marginTop: 40 }}>
              <div className="av" style={{ width: 64, height: 64, margin: "0 auto 18px" }}>
                <Icon name="chat" size={28} />
              </div>
              <b style={{ fontSize: 17 }}>Mulai Percakapan</b>
              <p className="m" style={{ margin: "8px 0 20px" }}>
                Tanyakan apapun kepada Ir, Achmad Holil Noor Ali, M.kom
              </p>
              <div style={{ maxWidth: 390, margin: "auto" }}>
                {suggestions.map((s) => (
                  <button className="sug" type="button" key={s}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
        <div className="in2">
          <input placeholder="Tulis pesan..." aria-label="Tulis pesan" />
          <div className="row">
            <span className="m">
              <Icon name="clip" />
            </span>
            <button className="snd" type="button" aria-label="Kirim">
              <Icon name="send" />
            </button>
          </div>
        </div>
        <div className={`ov ${on}`} onClick={() => setDrawer(false)} />
        <aside className={`dw ${on}`} aria-hidden={!drawer}>
          <div className="row sp dh">
            <Link className="row" style={{ gap: 12, cursor: "pointer" }} to="/mentee">
              <Icon name="l" /> Kembali
            </Link>
            <a
              role="button"
              aria-label="Tutup menu"
              style={{ cursor: "pointer", color: "var(--m)" }}
              onClick={() => setDrawer(false)}
            >
              <Icon name="x" />
            </a>
          </div>
          <div style={{ padding: "14px 15px", borderBottom: "1px solid var(--l)" }}>
            <button className="btn" type="button" style={{ width: "100%" }}>
              <Icon name="chat" /> Chat Baru
            </button>
          </div>
          <div
            className="m b sm"
            style={{ padding: "16px 15px 8px", textTransform: "uppercase", letterSpacing: ".3px" }}
          >
            Riwayat Chat
          </div>
        </aside>
      </div>
    </div>
  );
}
