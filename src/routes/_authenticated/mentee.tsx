import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Outlet } from "@tanstack/react-router";

import { CompleteProfileForm, MenteeProfileProvider } from "@/components/mentoo/mentee-profile";
import { LoadFailed } from "@/components/mentoo/ui";
import { supabase } from "@/integrations/supabase/browser-client";
import {
  knownInterests,
  metadataInterests,
  parseStoredMenteeProfile,
} from "@/lib/mentee-profile";

// Mentee screens open only once the signed-in user's data has a name and enough interests.
export const Route = createFileRoute("/_authenticated/mentee")({
  component: MenteeLayout,
});

function MenteeLayout() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const queryKey = ["mentee-user", user.id];
  const { data, isPending, isError, refetch } = useQuery({
    queryKey,
    queryFn: async () => {
      const { data: row, error } = await supabase
        .from("mentee_users")
        .select("full_name, email, interest_field, my_mentors")
        .eq("id", user.id)
        .maybeSingle();
      if (error) throw error;

      const email = (row?.email || user.email || "").trim();
      const fromRow = parseStoredMenteeProfile({
        name: row?.full_name ?? "",
        email,
        interests: row?.interest_field,
      });
      if (fromRow) return row;

      // Backup when trigger missed metadata (email confirm / schema cutover).
      const meta = user.user_metadata ?? {};
      const metaName = String(meta["name"] ?? meta["full_name"] ?? "").trim().slice(0, 100);
      const metaInterest = metadataInterests(meta["interests"] ?? meta["interest_field"]);
      const mergedName = (row?.full_name?.trim() || metaName).slice(0, 100);
      const mergedInterests = knownInterests([
        ...(row?.interest_field ?? []),
        ...metaInterest,
      ]);
      const recovered = parseStoredMenteeProfile({
        name: mergedName,
        email,
        interests: mergedInterests,
      });
      if (!recovered) return row;

      const { error: upsertError } = await supabase.from("mentee_users").upsert({
        id: user.id,
        full_name: recovered.name,
        email: recovered.email,
        interest_field: recovered.interests,
      });
      if (upsertError) throw upsertError;

      const { data: saved, error: reloadError } = await supabase
        .from("mentee_users")
        .select("full_name, email, interest_field, my_mentors")
        .eq("id", user.id)
        .maybeSingle();
      if (reloadError) throw reloadError;
      return saved;
    },
  });

  if (isPending) return <div className="mentoo" />;
  if (isError) return <LoadFailed onRetry={() => void refetch()} />;

  const profile = parseStoredMenteeProfile({
    name: data?.full_name ?? "",
    email: data?.email || user.email || "",
    interests: data?.interest_field,
  });
  if (!profile) {
    return (
      <CompleteProfileForm
        userId={user.id}
        email={user.email || data?.email || ""}
        initialName={data?.full_name ?? ""}
        initialInterests={knownInterests(data?.interest_field)}
        onDone={() => queryClient.invalidateQueries({ queryKey })}
      />
    );
  }

  return (
    <MenteeProfileProvider value={profile}>
      <Outlet />
    </MenteeProfileProvider>
  );
}
