import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Outlet } from "@tanstack/react-router";

import { CompleteProfileForm, MenteeProfileProvider } from "@/components/mentoo/mentee-profile";
import { LoadFailed } from "@/components/mentoo/ui";
import { supabase } from "@/integrations/supabase/client";
import { menteeProfileSchema } from "@/lib/mentee-profile";

// Mentee screens open only once the signed-in user's data has a name and enough interests.
export const Route = createFileRoute("/_authenticated/mentee")({
  component: MenteeLayout,
});

function MenteeLayout() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const queryKey = ["profile", user.id];
  const { data, isPending, isError, refetch } = useQuery({
    queryKey,
    queryFn: async () => {
      const { data: row, error } = await supabase
        .from("profiles")
        .select("name, email, interests")
        .eq("id", user.id)
        .maybeSingle();
      if (error) throw error;
      return row;
    },
  });

  if (isPending) return <div className="mentoo" />;
  if (isError) return <LoadFailed onRetry={() => void refetch()} />;

  const profile = menteeProfileSchema.safeParse({
    name: data?.name ?? "",
    email: data?.email || user.email,
    interests: data?.interests ?? [],
  });
  if (!profile.success) {
    return (
      <CompleteProfileForm
        userId={user.id}
        email={user.email}
        initialName={data?.name ?? ""}
        onDone={() => queryClient.invalidateQueries({ queryKey })}
      />
    );
  }

  return (
    <MenteeProfileProvider value={profile.data}>
      <Outlet />
    </MenteeProfileProvider>
  );
}
