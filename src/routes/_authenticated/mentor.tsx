import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Outlet } from "@tanstack/react-router";

import {
  MentorOnboarding,
  MentorProvider,
  mentorQueryKey,
  type Mentor,
  type MentorBot,
} from "@/components/mentoo/mentor";
import { LoadFailed } from "@/components/mentoo/ui";
import { supabase } from "@/integrations/supabase/browser-client";

// Mentor portal: opens only after the signed-in user has submitted the application form.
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

  return (
    <MentorProvider value={data}>
      <Outlet />
    </MentorProvider>
  );
}
