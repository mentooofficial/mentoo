<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Mentoo UI
- The Mentoo look is the user's own CSS, ported verbatim into the end of `src/styles.css` (short class names such as `.card`, `.btn`, `.row`); pages use those classes inside a `.mentoo` wrapper instead of Tailwind utilities. Why: the user requires the screens to match their supplied HTML exactly.
- Shared Mentoo pieces (icons, avatar, bottom tab bar) live in `src/components/mentoo/ui.tsx`. Why: one source for markup repeated on every screen.

## Accounts and mentee data
- Sign-in and sign-up share `src/routes/auth.tsx`; every signed-in screen lives under `src/routes/_authenticated/`, whose `route.tsx` redirects to `/auth` without a session. Why: one gate, per the Supabase Auth route rules.
- `_authenticated/route.tsx` checks the session only; each portal has its own layout route beside it that gates on that portal's data. Why: one account may open the mentee screens, the mentor portal or both.
- `_authenticated/mentee.tsx` loads the user's `profiles` row and shows the completion form until it has a name and enough interests, then provides it through `useMenteeProfile()`. Why: accounts created without sign-up answers still end up with complete data.
- The `profiles` row is created by the `on_auth_user_created` trigger from the sign-up metadata, not by the browser. Why: with email confirmation on there is no session right after sign-up.
- Form rules and the interest list live in `src/lib/mentee-profile.ts`. Why: sign-up, completion and tests share one definition.

## Mentor portal
- `_authenticated/mentor.tsx` loads the user's `mentors` row (keyed by the account id) and shows the application form until it exists, then provides it through `useMentor()`; shared mentor pieces (shell, form, CV upload) live in `src/components/mentoo/mentor.tsx`. Why: onboarding must come before any mentor screen.
- `/auth?tujuan=mentor` is the same sign-in page aimed at the mentor portal: sign-up asks for email and password only and returns to `/mentor`. Why: mentor details are collected by the application form, not at sign-up.
- Mentor form, CV and Twin Vault rules live in `src/lib/mentor-profile.ts`; the CV is one PDF per mentor in the private `mentor-cv` bucket, and the bucket repeats the type and size limits. Why: the browser check alone can be bypassed.
- `mentors.status` is not writable by the mentor (column-level grants). Why: verification is decided by Mentoo, not by the applicant.
- Chatbot settings live in `mentor_chatbots` and its knowledge entries in `mentor_knowledge`, both owned by the mentor id; the entry cap is enforced by a database trigger. Why: the Twin Vault must persist per mentor.
- Mentor Insight and Riwayat still show the sample figures from the supplied design. Why: chats are not recorded yet.
