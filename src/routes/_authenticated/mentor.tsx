import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Outlet } from "@tanstack/react-router";

import { MentorOnboarding, MentorProvider, mentorQueryKey } from "@/components/mentoo/mentor";
import { LoadFailed } from "@/components/mentoo/ui";
import { supabase } from "@/integrations/supabase/client";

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
    queryFn: async () => {
      const { data: row, error } = await supabase
        .from("mentors")
        .select("*")
        .eq("id", user.id)
        .maybeSingle();
      if (error) throw error;
      return row;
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
