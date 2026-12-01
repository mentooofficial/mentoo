import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { useMenteeProfile } from "@/components/mentoo/mentee-profile";
import { Avatar, Icon, MenteeShell, pageHead } from "@/components/mentoo/ui";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/mentee/profil")({
  head: () => pageHead("Profil – Mentoo", "Profil mentee kamu di Mentoo."),
  component: Profil,
});

function Profil() {
  const profile = useMenteeProfile();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  }
  const rows = [
    ["user", "Nama sapaan:", profile.name.split(/\s+/)[0] ?? profile.name],
    ["chat", "Gaya penjelasan:", "-"],
    ["book", "Minat bidang:", profile.interests.join(", ")],
  ] as const;
  return (
    <MenteeShell on="/mentee/profil">
      <h3 className="pt" style={{ fontSize: 24, marginBottom: 16 }}>
        Profil
      </h3>
      <div className="card" style={{ padding: 24 }}>
        <div className="row" style={{ gap: 16 }}>
          <Avatar text={profile.name.charAt(0).toUpperCase()} style={{ width: 64, height: 64, fontSize: 24 }} />
          <div>
            <b style={{ fontSize: 17 }}>{profile.name}</b>
            <div className="m">{profile.email}</div>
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
      <button
        type="button"
        className="btn red"
        style={{ width: "100%", marginTop: 16, background: "#fcfcfd" }}
        onClick={signOut}
      >
        <Icon name="out" /> Keluar
      </button>
    </MenteeShell>
  );
}
