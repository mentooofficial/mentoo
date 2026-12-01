import { createFileRoute, Link } from "@tanstack/react-router";

import { Avatar, Icon, Verified, pageHead, type IconName } from "@/components/mentoo/ui";

export const Route = createFileRoute("/")({
  head: () =>
    pageHead(
      "Mentoo – Connect · Grow · Succeed",
      "Punya mentor hebat di sakumu, 24/7. Dapatkan arahan personal untuk skripsi, riset, karier, dan proyek dari Mentor-Twin.",
    ),
  component: Landing,
});

const stats: [IconName, string, string, string][] = [
  ["users", "32", "Mahasiswa Mencoba", "Sejak launching beta"],
  ["chat", "146", "Percakapan", "Tiada sebab-berhenti"],
  ["cyc", "68%", "Kembali Lagi", "Dalam 7 hari pertama"],
  ["moon", "54%", "Chat Malam", "Setelah jam 21.00"],
];
const prob = [
  ["Bingung menentukan prioritas", "Terlalu banyak tugas, tidak tahu harus mulai dari mana dahulu."],
  ["Menunggu feedback terlalu lama", "Jadwal mentor padat, balasan baru datang berhari-hari kemudian."],
  ["Malu bertanya hal dasar", "Takut dinilai tidak pintar, jadi pertanyaan tertahan dan terlupakan."],
  ["Progres mandek saat malam", "Ide mengalir malam hari, tapi tidak ada tempat untuk diskusi."],
] as const;
const steps = [
  ["Pilih Mentor-Twin", "Jelajahi dan pilih mentor yang cocok dengan kebutuhanmu."],
  ["Ceritakan masalahmu", "Chat bebas — dari proyek, studi kasus, karier, sampai tugas."],
  ["Dapatkan arahan personal", "Mentor-Twin beri langkah konkret yang bisa langsung dijalankan."],
  ["Kirim progres & iterasikan", "Update hasilmu, dapatkan feedback lanjutan kapan saja."],
] as const;
const features: [IconName, string, string][] = [
  ["chat", "Twin-Chat", "Chat interaktif dengan Mentor-Twin yang mewarisi konteks dan gaya bicara mentor."],
  ["db", "Twin-Vault", "Setiap Mentor-Twin dilengkapi knowledge vault mentor asli — bukan sekadar AI generik."],
  ["star", "Coin Economy", "Gunakan coin untuk membuka Mentor-Twin dan chat sesuai kebutuhanmu."],
];
const bars = [
  ["Skripsi - Bab 3", 78],
  ["Riset Literatur", 52],
  ["Proyek Capstone", 32],
] as const;
const twins = [
  ["H", "Holil-Twin", "Skripsi & Riset", "#3b82f6"],
  ["D", "Dr. Sari-Twin", "Karier Profesional", "#f97316"],
  ["R", "Rizky-Twin", "Startup & Produk", "#16a34a"],
] as const;
const prices = [
  {
    name: "Gratis",
    price: "Rp0",
    note: "Cocok untuk coba-coba",
    items: ["3 chat per hari", "Akses 2 Mentor-Twin", "Progress tracking dasar"],
    cta: "Mulai Gratis",
    pop: false,
  },
  {
    name: "180 Coin",
    price: "Rp20.000",
    note: "Untuk pengguna aktif",
    items: ["~180 chat percakapan", "Akses semua Mentor-Twin", "Progress tracking lengkap", "Prioritas respons"],
    cta: "Beli 180 Coin",
    pop: true,
  },
  {
    name: "500 Coin",
    price: "Rp50.000",
    note: "Yang serius belajar",
    items: [
      "~500 chat percakapan",
      "Akses semua Mentor-Twin",
      "Progress tracking lengkap",
      "Prioritas respons",
      "Konsultasi mendalam",
    ],
    cta: "Beli 500 Coin",
    pop: false,
  },
];
const ctaPoints: [IconName, string][] = [
  ["spk", "AI dan asisten"],
  ["users", "Jangkauan masif"],
  ["tr", "Insight real-time"],
  ["star", "Kontrol penuh"],
];

function Logo() {
  return (
    <div className="logo" style={{ color: "var(--t)" }}>
      <i>👥</i>Mentoo
    </div>
  );
}

function Landing() {
  return (
    <div className="mentoo">
      <div className="hero">
        <div className="wrap">
          <div className="nav">
            <Logo />
            <div className="row">
              <Link className="btn out sm" style={{ background: "none", border: 0 }} to="/mentor">
                Ajukan Profil Mentor
              </Link>
              <Link className="btn sm" to="/mentee">
                Coba Gratis <Icon name="ar" />
              </Link>
            </div>
          </div>
          <div className="g2">
            <div>
              <span className="tag" style={{ fontWeight: 500 }}>
                ✦ Mentor-Twin berbasis Knowledge Vault
              </span>
              <h1>
                Punya Mentor Hebat
                <br />
                di Sakumu, <b>24/7</b>
              </h1>
              <p className="m" style={{ maxWidth: 380, marginBottom: 22 }}>
                Dapatkan arahan personal untuk skripsi, riset, karier, dan proyek dari Mentor-Twin
                kapan saja. Tanpa menunggu jadwal mentoring.
              </p>
              <Link className="btn" to="/mentee/cari">
                Temukan Mentor-Twin <Icon name="ar" />
              </Link>
              <div className="row sm m" style={{ marginTop: 22 }}>
                <span style={{ display: "flex" }}>
                  {[1, 2, 3].map((n) => (
                    <span
                      key={n}
                      className="av p2"
                      style={{ width: 26, height: 26, marginRight: -8, border: "2px solid #fff" }}
                    />
                  ))}
                </span>
                &nbsp;&nbsp;
                <span style={{ color: "#f59e0b", letterSpacing: 1 }}>★★★★★</span> 8 percaya oleh
                mahasiswa di seluruh Indonesia
              </div>
            </div>
            <div style={{ position: "relative" }}>
              <div className="ph">
                <div className="row" style={{ paddingBottom: 8, borderBottom: "1px solid var(--l)" }}>
                  <Avatar variant="p2" style={{ width: 30, height: 30 }} />
                  <div>
                    <b className="sm">Holil-Twin</b>
                    <div className="sm" style={{ color: "var(--g)" }}>
                      ● Online
                    </div>
                  </div>
                </div>
                <div style={{ height: 230 }}>
                  <div className="bub">Halo! Aku Holil-Twin. Apa yang bisa kubantu hari ini?</div>
                  <div className="bub me">Gimana cara mulai skripsi?</div>
                  <div className="bub">
                    Pertanyaan bagus! Dari situ, mulailah dengan menentukan masalah utama dan target
                    risetmu.
                  </div>
                </div>
                <div className="row">
                  <div className="bub" style={{ flex: 1, margin: 0, color: "#999" }}>
                    Tulis pesan...
                  </div>
                  <span
                    className="snd on"
                    style={{ width: 26, height: 26, borderRadius: "50%", margin: 0 }}
                  >
                    <Icon name="send" size={12} />
                  </span>
                </div>
              </div>
              <div className="card float">
                <b>✦ AI Mentor-Twin</b>
                <div className="m" style={{ fontSize: 10 }}>
                  Selalu tersedia berdasarkan Vault mentor asli.
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="wrap sec" style={{ border: 0, padding: "36px 24px" }}>
        <div className="g4">
          {stats.map((s) => (
            <div className="stat" key={s[2]}>
              <div className="ic">
                <Icon name={s[0]} />
              </div>
              <b>{s[1]}</b>
              <div className="sm b">{s[2]}</div>
              <div className="m" style={{ fontSize: 11 }}>
                {s[3]}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="sec">
        <div className="wrap">
          <h2 style={{ marginBottom: 28 }}>
            Mahasiswa tidak kekurangan informasi —<br />
            mereka kekurangan <b>arahan.</b>
          </h2>
          <div className="g4">
            {prob.map((p) => (
              <div className="card" style={{ padding: 18 }} key={p[0]}>
                <div className="ic o">
                  <Icon name="clk" />
                </div>
                <b className="sm">{p[0]}</b>
                <p className="m sm" style={{ marginTop: 6 }}>
                  {p[1]}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="sec">
        <div className="wrap">
          <h2>Cara Kerja Mentoo</h2>
          <p className="sub">Empat langkah sederhana untuk mulai dapat arahan.</p>
          <div className="g4">
            {steps.map((s, i) => (
              <div className="step card" key={s[0]}>
                <div className="n">{i + 1}</div>
                <b className="sm">{s[0]}</b>
                <p className="m sm" style={{ marginTop: 6 }}>
                  {s[1]}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="sec">
        <div className="wrap">
          <h2>Yang membuat Mentoo berbeda</h2>
          <p className="sub">Bukan sekadar chatbot — ini mentor yang benar-benar memahami budayanya.</p>
          <div className="g3" style={{ gridTemplateColumns: "1fr 1fr", alignItems: "start" }}>
            <div>
              {features.map((f) => (
                <div
                  className="card row"
                  style={{ padding: 16, marginBottom: 14, alignItems: "flex-start" }}
                  key={f[1]}
                >
                  <div className="ic" style={{ margin: 0 }}>
                    <Icon name={f[0]} />
                  </div>
                  <div>
                    <b>{f[1]}</b>
                    <p className="m sm">{f[2]}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="card" style={{ padding: 20 }}>
              <div className="row sp">
                <b className="sm">Dashboard Kamu</b>
                <span className="m sm">Minggu ini</span>
              </div>
              {bars.map((b) => (
                <div key={b[0]}>
                  <div
                    className="sm"
                    style={{ marginTop: 14, display: "flex", justifyContent: "space-between" }}
                  >
                    <span>{b[0]}</span>
                    <span className="m">{b[1]}%</span>
                  </div>
                  <div style={{ height: 5, background: "#e5e7eb", borderRadius: 9, marginTop: 5 }}>
                    <div
                      style={{
                        height: 5,
                        width: `${b[1]}%`,
                        background: "var(--b)",
                        borderRadius: 9,
                      }}
                    />
                  </div>
                </div>
              ))}
              <div
                className="row sp"
                style={{ background: "var(--bl)", padding: 12, borderRadius: 10, marginTop: 18 }}
              >
                <span className="sm">
                  Saldo coin
                  <br />
                  <b style={{ fontSize: 16 }}>180 coin</b>
                </span>
                <Icon name="tr" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="sec">
        <div className="wrap">
          <h2>Pilih mentor yang paling nyambung</h2>
          <p className="sub">Setiap Mentor-Twin punya keahlian dan gaya bimbingan berbeda.</p>
          <div className="g4">
            {twins.map((m) => (
              <div className="card pcard" key={m[1]}>
                <div className="av" style={{ background: m[3], color: "#fff" }}>
                  {m[0]}
                </div>
                <b className="sm">
                  {m[1]} <Verified />
                </b>
                <div className="m" style={{ fontSize: 11 }}>
                  {m[2]}
                </div>
                <div className="sm" style={{ margin: "6px 0" }}>
                  <span style={{ color: "var(--o)" }}>★</span> 4.9 · Twin Ready
                </div>
                <a className="sm" style={{ color: "var(--b)", fontWeight: 600 }}>
                  Lihat Twin →
                </a>
              </div>
            ))}
            <Link
              to="/mentee/cari"
              className="card pcard"
              style={{
                background: "var(--bl)",
                border: "1px dashed #9ec4f5",
                display: "grid",
                placeContent: "center",
              }}
            >
              <b className="sm" style={{ color: "var(--b)" }}>
                <Icon name="ar" />
                <br />
                Lihat semua mentor
              </b>
              <div className="m" style={{ fontSize: 11 }}>
                Jelajahi 20+ Mentor-Twin
              </div>
            </Link>
          </div>
        </div>
      </div>

      <div className="sec">
        <div className="wrap">
          <h2>Mulai dengan mudah</h2>
          <p className="sub">Gunakan coin untuk membuka Mentor-Twin dan chat sesuai kebutuhanmu.</p>
          <div className="g3" style={{ maxWidth: 700, margin: "auto", alignItems: "center" }}>
            {prices.map((p) => (
              <div className={`card price ${p.pop ? "pop" : ""}`} key={p.name}>
                <div className="sm m">{p.name}</div>
                <h3>{p.price}</h3>
                <div className="m" style={{ fontSize: 11, marginBottom: 10 }}>
                  {p.note}
                </div>
                <ul>
                  {p.items.map((x) => (
                    <li key={x}>
                      <Icon name="chk" />
                      {x}
                    </li>
                  ))}
                </ul>
                <Link
                  className={`btn ${p.pop ? "" : "out"}`}
                  style={{ width: "100%", marginTop: 12 }}
                  to="/mentee"
                >
                  {p.cta}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="wrap" style={{ paddingBottom: 40 }}>
        <div className="cta">
          <h2>Bangun Mentor-Twin Anda</h2>
          <p style={{ opacity: 0.9, margin: "6px 0 20px" }}>
            Jadilah Mentor Partner — ubah keahlian Anda menjadi Mentor-Twin yang menjangkau ribuan
            mahasiswa, 24/7.
          </p>
          <div
            className="row"
            style={{ justifyContent: "center", gap: 40, fontSize: 12, marginBottom: 22 }}
          >
            {ctaPoints.map((c) => (
              <span key={c[1]}>
                <Icon name={c[0]} />
                <br />
                {c[1]}
              </span>
            ))}
          </div>
          <Link className="btn w" to="/mentor">
            Ajukan Profil Mentor <Icon name="ar" />
          </Link>
        </div>
      </div>

      <footer>
        <div className="wrap">
          <div className="g">
            <div>
              <Logo />
              <p style={{ marginTop: 8, maxWidth: 220 }}>
                Platform mentoring AI yang menghubungkan mahasiswa dengan Mentor-Twin dari berbagai
                bidang keahlian.
              </p>
            </div>
            <div>
              <h5>Produk</h5>
              <a>Cara Kerja</a>
              <a>Mentor-Twin</a>
              <a>Harga</a>
              <a>Coin Economy</a>
            </div>
            <div>
              <h5>Perusahaan</h5>
              <a>Tentang Kami</a>
              <a>Blog</a>
              <a>Karier</a>
              <a>Kontak</a>
            </div>
            <div>
              <h5>Bantuan</h5>
              <a>Pusat Bantuan</a>
              <a>Syarat &amp; Ketentuan</a>
              <a>Kebijakan Privasi</a>
              <a>FAQ</a>
            </div>
          </div>
          <div
            className="row sp sm m"
            style={{ marginTop: 28, paddingTop: 18, borderTop: "1px solid var(--l)" }}
          >
            <span>© 2026 Mentoo · Connect · Grow · Succeed</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
