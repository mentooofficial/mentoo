import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { MentorAction, useMyMentorIds } from "@/components/mentoo/unlock";
import { Avatar, Icon, LoadFailed, MenteeShell, Verified, mentorDisplayName, pageHead } from "@/components/mentoo/ui";
import { supabase } from "@/integrations/supabase/browser-client";

export const Route = createFileRoute("/_authenticated/mentee/cari")({
  head: () => pageHead("Cari Mentor – Mentoo", "Jelajahi dan pilih Mentor-Twin yang cocok untukmu."),
  component: CariMentor,
});

type Tab = "saya" | "semua";

function EmptyBox({ children }: { children: string }) {
  return (
    <div
      className="card m"
      style={{
        padding: 18,
        textAlign: "center",
        border: "1px solid var(--l)",
        boxShadow: "none",
      }}
    >
      {children}
    </div>
  );
}

function CariMentor() {
  const { user } = Route.useRouteContext();
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<Tab>("semua");
  const [notice, setNotice] = useState<string | null>(null);

  const mine = useMyMentorIds(user.id);
  const bots = useQuery({
    queryKey: ["mentee", "active-bots"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("mentor_bots")
        .select("id, name, institution, specialist, rating, total_mentees, rating_count, photo_url")
        .eq("is_active", true)
        .eq("verified", true)
        .order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

  if (bots.isPending || mine.isPending) {
    return (
      <MenteeShell on="/mentee/cari">
        <div className="mentoo" />
      </MenteeShell>
    );
  }
  if (bots.isError || mine.isError) {
    return (
      <MenteeShell on="/mentee/cari">
        <LoadFailed
          onRetry={() => {
            void bots.refetch();
            void mine.refetch();
          }}
        />
      </MenteeShell>
    );
  }

  const unlockedIds = new Set(mine.data);
  const needle = q.trim().toLowerCase();
  const matches = bots.data.filter(
    (b) =>
      !needle ||
      b.name.toLowerCase().includes(needle) ||
      (b.institution ?? "").toLowerCase().includes(needle) ||
      b.specialist.some((s) => s.toLowerCase().includes(needle)),
  );
  const mineList = matches.filter((b) => unlockedIds.has(b.id));
  const lockedList = matches.filter((b) => !unlockedIds.has(b.id));
  const list = tab === "saya" ? mineList : lockedList;
  const mineTotal = bots.data.filter((b) => unlockedIds.has(b.id)).length;
  const lockedTotal = bots.data.length - mineTotal;

  function emptyText() {
    if (needle) return `Tidak ada mentor untuk “${q.trim()}”.`;
    if (tab === "saya") return "Belum ada mentor yang dibuka. Buka mentor di tab Semua Mentor.";
    if (bots.data!.length === 0) return "Belum ada mentor terverifikasi untuk ditampilkan.";
    return "Semua mentor sudah kamu buka.";
  }

  return (
    <MenteeShell on="/mentee/cari">
      <h3 className="cm-title">Cari Mentor</h3>

      <div className="cm-search">
        <label className="cm-field" htmlFor="cari-mentor-q">
          <Icon name="search" />
          <input
            id="cari-mentor-q"
            className="in"
            placeholder="Cari nama, kampus, keahlian"
            aria-label="Cari mentor"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
      </div>

      <div className="cm-sec">
        <h4 className="cm-h">Mentor Saya</h4>
        <button
          type="button"
          className="cm-all"
          onClick={() => setTab(tab === "saya" ? "semua" : "saya")}
          aria-expanded={tab === "saya"}
        >
          Lihat semua
        </button>
      </div>

      <div className="cm-strip">
        {mineList.length > 0 ? (
          <>
            <div className="cm-card">
              <div className="cm-top">
                <Avatar
                  src={mineList[0].photo_url}
                  text={mentorDisplayName(mineList[0].name).charAt(0).toUpperCase()}
                  style={{ width: 44, height: 44, background: "#fff", color: "#0a3fa8", fontWeight: 800 }}
                />
                <div>
                  <div className="cm-name">{mentorDisplayName(mineList[0].name)}</div>
                  <div className="cm-meta">{mineTotal} mentor dibuka</div>
                </div>
              </div>
              <div className="cm-actions">
                <MentorAction
                  userId={user.id}
                  botId={mineList[0].id}
                  botName={mentorDisplayName(mineList[0].name)}
                  unlocked
                  className="btn cm-chat"
                />
              </div>
            </div>
            <button type="button" className="cm-new" onClick={() => setTab("semua")}>
              <span className="cm-plus">
                <Icon name="plus" />
              </span>
              <span>Buka mentor baru</span>
            </button>
          </>
        ) : (
          <>
            <button type="button" className="cm-new" onClick={() => setTab("semua")}>
              <span className="cm-plus">
                <Icon name="plus" />
              </span>
              <span>Buka mentor baru</span>
            </button>
            <div className="cm-none">
              Belum ada mentor yang dibuka. Pilih mentor di bawah lalu tekan <b>Buka</b>.
            </div>
          </>
        )}
      </div>

      <div className="cm-sec2">
        <h4 className="cm-h">Terbaru & cocok untukmu</h4>
        <div className="cm-filters" role="group" aria-label="Kategori mentor">
          <button
            type="button"
            className={`cm-pill${tab === "semua" ? " on" : ""}`}
            aria-pressed={tab === "semua"}
            onClick={() => setTab("semua")}
          >
            Semua
          </button>
          <span className="cm-pill off" aria-hidden="true">
            Twin Ready
          </span>
          <span className="cm-pill off" aria-hidden="true">
            Kampusku
          </span>
          <span className="cm-pill off" aria-hidden="true">
            Rating
          </span>
        </div>
      </div>

      {notice ? (
        <div className="cm-note" role="status">
          {notice}
        </div>
      ) : null}

      {list.length === 0 ? (
        <EmptyBox>{emptyText()}</EmptyBox>
      ) : (
        list.map((b, i) => (
          <div className="cm-item" key={b.id}>
            <div className="cm-top">
              <Avatar
                src={b.photo_url}
                text={mentorDisplayName(b.name).charAt(0).toUpperCase()}
                variant={i % 2 === 0 ? "p1" : "p2"}
                style={{ width: 56, height: 56, borderRadius: 18, fontSize: 22 }}
              />
              <div className="cm-info">
                <div className="cm-line">
                  <span className="cm-name">{mentorDisplayName(b.name)}</span>
                  <Verified />
                  <span className="cm-tag twin">
                    <Icon name="fire" size={12} /> Twin Ready
                  </span>
                </div>
                <div className="cm-sub2">
                  {b.specialist.join(" · ") || (b.institution ?? "—")}
                </div>
                <div className="cm-sub2">
                  <span className="cm-star">★</span> {b.rating} ({b.rating_count}) &nbsp;{" "}
                  {b.total_mentees} mentee
                </div>
              </div>
            </div>
            <div className="cm-foot">
              <MentorAction
                userId={user.id}
                botId={b.id}
                botName={mentorDisplayName(b.name)}
                unlocked={unlockedIds.has(b.id)}
                className="btn cm-open"
                onUnlocked={() => {
                  setNotice(`${mentorDisplayName(b.name)} berhasil dibuka dan sekarang ada di Mentor Saya.`);
                  setTab("saya");
                }}
              />
            </div>
          </div>
        ))
      )}
    </MenteeShell>
  );
}
