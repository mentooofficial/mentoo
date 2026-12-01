import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";

import { CompleteProfileForm, MenteeProfileProvider } from "@/components/mentoo/mentee-profile";
import { supabase } from "@/integrations/supabase/client";
import { menteeProfileSchema } from "@/lib/mentee-profile";

// Signed-in screens. The session lives in the browser, so this subtree renders there only.
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    return { user: { id: data.user.id, email: data.user.email ?? "" } };
  },
  component: SignedInLayout,
});

function SignedInLayout() {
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
  if (isError) {
    return (
      <div className="mentoo">
        <div className="mob">
          <div className="card of" role="alert">
            <b>Data kamu belum bisa dimuat.</b>
            <p className="m" style={{ margin: "4px 0 14px" }}>
              Periksa koneksi lalu coba lagi.
            </p>
            <button className="btn" type="button" onClick={() => refetch()}>
              Coba lagi
            </button>
          </div>
        </div>
      </div>
    );
  }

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
