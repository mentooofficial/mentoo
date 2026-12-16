import { createFileRoute, redirect } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/browser-client";

// Signed-in screens. The session lives in the browser, so this subtree renders there only.
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    // Prefer persisted local session so refresh does not force login again.
    const { data: sessionData } = await supabase.auth.getSession();
    let user = sessionData.session?.user ?? null;
    if (user) {
      const { data, error } = await supabase.auth.getUser();
      if (!error && data.user) user = data.user;
    }
    if (!user) {
      const next = `${location.pathname}${location.searchStr || ""}`;
      throw redirect({
        to: "/auth",
        search: location.pathname.startsWith("/mentor")
          ? { tujuan: "mentor" }
          : location.pathname.startsWith("/admin")
            ? { tujuan: "admin" }
            : next.startsWith("/mentee")
              ? {
                  // Coin checkout and other mentee pages: sign in / sign up first,
                  // then return to the same URL (including ?paket=…).
                  next,
                  mode: "masuk" as const,
                }
              : {},
      });
    }
    return {
      user: {
        id: user.id,
        email: user.email ?? "",
        user_metadata: user.user_metadata ?? {},
      },
    };
  },
});
