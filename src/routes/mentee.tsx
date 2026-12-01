import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { MenteeForm, MenteeProfileProvider } from "@/components/mentoo/mentee-profile";
import { readStoredProfile, type MenteeProfile } from "@/lib/mentee-profile";

export const Route = createFileRoute("/mentee")({
  component: MenteeLayout,
});

// Every mentee screen sits behind the data form: until it is completed, the form shows instead of the screen.
function MenteeLayout() {
  // undefined = not checked yet (browser storage is only readable after the page loads).
  const [profile, setProfile] = useState<MenteeProfile | null | undefined>(undefined);

  useEffect(() => {
    setProfile(readStoredProfile());
  }, []);

  if (profile === undefined) return <div className="mentoo" />;
  if (profile === null) return <MenteeForm onDone={setProfile} />;

  return (
    <MenteeProfileProvider value={profile}>
      <Outlet />
    </MenteeProfileProvider>
  );
}
