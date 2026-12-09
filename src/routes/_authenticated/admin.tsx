import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";

import { hasAdminLogin, isAdminEmail } from "@/lib/admin-access";

// Admin portal layout. Only the admin account may enter, and only after signing in
// through the admin login page during this visit; anyone else is sent to that page.
export const Route = createFileRoute("/_authenticated/admin")({
  beforeLoad: ({ context }) => {
    const { user } = context;
    if (!isAdminEmail(user.email) || !hasAdminLogin(user.id)) {
      throw redirect({ to: "/auth", search: { tujuan: "admin" }, replace: true });
    }
  },
  component: AdminLayout,
});

function AdminLayout() {
  return <Outlet />;
}
