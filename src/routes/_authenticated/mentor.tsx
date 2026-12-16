import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Outlet } from "@tanstack/react-router";

import {
  MentorOnboarding,
  MentorPendingVerification,
  MentorPrivacyAgreement,
  MentorProvider,
  hasAcceptedMentorPrivacy,
  isMentorVerified,
  mentorQueryKey,
  type Mentor,
  type MentorBot,
} from "@/components/mentoo/mentor";
import { LoadFailed } from "@/components/mentoo/ui";
import { supabase } from "@/integrations/supabase/browser-client";

// Mentor portal: apply → wait admin → privacy agree → Insight/Vault/Profil.
export const Route = createFileRoute("/_authenticated/mentor")({
  component: MentorLayout,
});

function MentorLayout() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const queryKey = mentorQueryKey(user.id);
  const { data, isPending, isError, refetch } = useQuery({
    queryKey,
    queryFn: async (): Promise<Mentor | null> => {
      const { data: row, error } = await supabase
        .from("mentor_users")
        .select("*, mentor_bots(*)")
        .eq("id", user.id)
        .maybeSingle();
      if (error) throw error;
      if (!row) return null;
      const bots = row.mentor_bots as MentorBot[] | MentorBot | null;
      const bot = Array.isArray(bots) ? (bots[0] ?? null) : bots;
      const { mentor_bots: _omit, ...userRow } = row;
      return { ...userRow, bot };
    },
  });

  if (isPending) return <div className="mentoo" />;
  if (isError) return <LoadFailed onRetry={() => void refetch()} />;
  if (!data) {
    return (
      <MentorOnboarding
        userId={user.id}
        email={user.email}
        onDone={() => queryClient.invalidateQueries({ queryKey })}
      />
    );
  }

  // Step 1: wait until admin verifies.
  if (!isMentorVerified(data)) {
    return <MentorPendingVerification mentor={data} />;
  }

  // Step 2: privacy policy after admin approval.
  if (!hasAcceptedMentorPrivacy(data)) {
    return (
      <MentorPrivacyAgreement
        mentor={data}
        onDone={() => queryClient.invalidateQueries({ queryKey })}
      />
    );
  }

  return (
    <MentorProvider value={data}>
      <Outlet />
    </MentorProvider>
  );
}
