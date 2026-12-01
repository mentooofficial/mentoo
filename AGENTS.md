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

## Mentee data form
- Every `/mentee/*` screen renders inside `src/routes/mentee.tsx`, which shows the data form until it is completed and then provides the answers through `useMenteeProfile()`. Why: one gate for all mentee screens.
- Form rules, the interest list and the browser-storage helpers live in `src/lib/mentee-profile.ts`; answers are inserted into the insert-only `mentees` table and a copy is kept on the device. Why: there is no sign-in yet, so visitors cannot read rows back.
