import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";

import { useMenteeProfile } from "@/components/mentoo/mentee-profile";
import { Avatar, Icon, MenteeShell, Verified, mentorDisplayName, pageHead } from "@/components/mentoo/ui";
import { MentorAction, useMyMentorIds } from "@/components/mentoo/unlock";
import { MenteeTopBar } from "@/components/mentoo/wallet";
import { supabase } from "@/integrations/supabase/browser-client";

export const Route = createFileRoute("/_authenticated/mentee/")({
  head: () =>
    pageHead("Beranda Mentee – Mentoo", "Temukan mentor terbaik untuk kariermu di Mentoo."),
  component: MenteeHome,
});

function EmptyMentorCard({ children }: { children: string }) {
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

function MenteeHome() {
  const { user } = Route.useRouteContext();
  const profile = useMenteeProfile();
  const firstName = profile.name.split(/\s+/)[0] ?? profile.name;
  const ids = useMyMentorIds(user.id);

  const mine = useQuery({
    queryKey: ["mentee", "my-mentors", user.id],
    queryFn: async () => {
      const { data: row, error } = await supabase
        .from("mentee_users")
        .select("my_mentors")
        .eq("id", user.id)
        .maybeSingle();
      if (error) throw error;
      const ids = row?.my_mentors ?? [];
      if (ids.length === 0) return [];
      const { data, error: botsError } = await supabase
        .from("mentor_bots")
        .select("id, name, institution, specialist, rating, total_mentees, photo_url")
        .in("id", ids)
        .eq("is_active", true)
        .eq("verified", true);
      if (botsError) throw botsError;
      const byId = new Map((data ?? []).map((b) => [b.id, b]));
      return ids.map((id) => byId.get(id)).filter(Boolean) as NonNullable<(typeof data)[number]>[];
    },
  });

  const bots = useQuery({
    queryKey: ["mentee", "active-bots", "home"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("mentor_bots")
        .select("id, name, institution, specialist, rating, total_mentees, photo_url")
        .eq("is_active", true)
        .eq("verified", true)
        .order("name")
        .limit(8);
      if (error) throw error;
      return data ?? [];
    },
  });

  return (
    <MenteeShell on="/mentee">
      <MenteeTopBar userId={user.id} />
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
      {mine.isPending ? null : mine.isError ? (
        <EmptyMentorCard>Mentor kamu belum bisa dimuat.</EmptyMentorCard>
      ) : mine.data.length === 0 ? (
        <EmptyMentorCard>Belum ada mentor. Cari mentor AI yang sesuai untukmu!</EmptyMentorCard>
      ) : (
        <div className="hs grid3">
          {mine.data.map((m) => (
            <div className="card mc" key={m.id}>
              <Avatar src={m.photo_url} text={mentorDisplayName(m.name).charAt(0).toUpperCase()} variant="p1" />
              <div className="b" style={{ color: "var(--o)" }}>
                ★ <span style={{ color: "var(--t)" }}>{m.rating}</span>
              </div>
              <div className="row b mc-name">
                <span className="mc-name-text">{mentorDisplayName(m.name)}</span>
                <Verified />
              </div>
              {m.specialist.length > 0 ? (
                <div className="m sm mc-clip">{m.specialist.join(", ")}</div>
              ) : null}
              {m.institution?.trim() ? (
                <div className="m sm mc-clip">
                  <Icon name="bld" size={12} /> {m.institution}
                </div>
              ) : null}
              <Link
                className="btn"
                style={{ width: "100%", marginTop: 10 }}
                to="/mentee/chat"
                search={{ bot: m.id }}
              >
                Chat
              </Link>
            </div>
          ))}
        </div>
      )}
      <div className="h">
        <b>Mentor untuk Kamu</b>
        <Link to="/mentee/cari">Lihat Semua →</Link>
      </div>
      {bots.isPending || ids.isPending ? null : bots.isError || ids.isError ? (
        <EmptyMentorCard>Rekomendasi mentor belum bisa dimuat.</EmptyMentorCard>
      ) : bots.data.filter((b) => !ids.data.includes(b.id)).length === 0 ? (
        <EmptyMentorCard>Belum ada rekomendasi mentor untuk ditampilkan.</EmptyMentorCard>
      ) : (
        <div className="hs grid3">
          {bots.data
            .filter((b) => !ids.data.includes(b.id))
            .map((m) => (
            <div className="card mc" key={m.id}>
              <Avatar src={m.photo_url} text={mentorDisplayName(m.name).charAt(0).toUpperCase()} variant="p1" />
              <div className="b" style={{ color: "var(--o)" }}>
                ★ <span style={{ color: "var(--t)" }}>{m.rating}</span>
              </div>
              <div className="row b mc-name">
                <span className="mc-name-text">{mentorDisplayName(m.name)}</span>
                <Verified />
              </div>
              {m.specialist.length > 0 ? (
                <div className="m sm mc-clip">{m.specialist.join(", ")}</div>
              ) : null}
              {m.institution?.trim() ? (
                <div className="m sm mc-clip">
                  <Icon name="bld" size={12} /> {m.institution}
                </div>
              ) : null}
              <div className="m sm mc-clip" style={{ marginBottom: 10 }}>
                0 · {m.total_mentees} mentee
              </div>
              <MentorAction
                userId={user.id}
                botId={m.id}
                botName={mentorDisplayName(m.name)}
                unlocked={false}
                style={{ width: "100%" }}
              />
            </div>
          ))}
        </div>
      )}
    </MenteeShell>
  );
}
