import { createFileRoute, redirect } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/client";

// Signed-in screens. The session lives in the browser, so this subtree renders there only.
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      throw redirect({
        to: "/auth",
        search: location.pathname.startsWith("/mentor") ? { tujuan: "mentor" } : {},
      });
    }
    return { user: { id: data.user.id, email: data.user.email ?? "" } };
  },
});
