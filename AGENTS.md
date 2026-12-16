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

## Mentor-Twin chat (OpenRouter)
- Mentee chat replies come from OpenRouter via the server function `generateMentorReply` (`src/lib/mentor-reply.ts` + `src/lib/openrouter.server.ts`), not from the browser. Why: the API key must never ship to the client.
- The model prefers free but strong chat models (`deepseek/deepseek-chat-v3-0324:free`, then other `:free` fallbacks). Why: no paid quota required.
- Before the call, the client loads that mentor's Twin Vault through RPC `get_mentor_chat_context` (only unlocked mentees / the mentor / admin). The system prompt always includes enabled `knowledge` plus `prompt` / `personality`. Why: each Mentor-Twin must answer from its own vault. Manual SQL: `sql/mentor_chat_context.sql`.
- Secret: set `OPENROUTER_API_KEY` in Lovable Secrets (and local `.env.local` for `npm run dev`). Never put the key in committed files or `VITE_*` env vars.
- Netlify host: `netlify.toml` builds with `NITRO_PRESET=netlify`, publish `dist`; `public/_redirects` sends non-file routes to `/.netlify/functions/server` so refresh on deep URLs is not 404. Set `OPENROUTER_API_KEY` (and optional `OPENROUTER_SITE_URL`) in the Netlify site env — never `VITE_*`.

## Coin wallet
- New mentees get 100 coins on sign-up (`mentee_users.coins`; trigger `handle_new_user` and column default). Why: signup bonus.
- Packages (landing + `/mentee/beli-coin`): signup bonus 100 (gratis), Rp20.000→180, Rp30.000→350, Rp100.000→1100; landing shows duration + price on the button (`src/lib/coins.ts`). Why: purchase CTA is price-first. Manual SQL update: `sql/coin_packages_update.sql`.
- Only signed-in mentees can buy: landing buy links to `/mentee/beli-coin?paket=…` (auth gate + `next` return); checkout picks a dummy payment method then RPC `confirm_coin_purchase` adds coins and writes `coin_purchases`. Why: wallet and payment choice must be persisted server-side. Manual SQL: `sql/coin_wallet.sql` (coins column grants, purchases table, RPC, signup trigger).
- Unlocking a mentor costs 50 coins: RPC `unlock_mentor_bot` deducts from `mentee_users.coins` and appends the bot id to `my_mentors` (idempotent if already unlocked; `insufficient_coins` when balance is low). Client cannot UPDATE `my_mentors` directly. Manual SQL: `sql/unlock_mentor_coin.sql`.
- Each chat turn (1 mentee message + 1 mentor reply) costs 1 coin via RPC `spend_chat_coin` before the message is sent. Manual SQL: `sql/chat_message_coin.sql`.
- Revenue split: after mentee spend, `mentoo_split_mentee_spend` credits 30% (floor) to `mentor_users.coins` and the remainder to `admin_users.coins`. Unlock 50 → 15/35; chat 1 → 0/1. Manual SQL: `sql/mentor_access_and_revenue.sql`.

## Mentoo UI
- The Mentoo look is the user's own CSS, ported verbatim into the end of `src/styles.css` (short class names such as `.card`, `.btn`, `.row`); pages use those classes inside a `.mentoo` wrapper instead of Tailwind utilities. Why: the user requires the screens to match their supplied HTML exactly.
- Shared Mentoo pieces (icons, avatar, bottom tab bar) live in `src/components/mentoo/ui.tsx`. Why: one source for markup repeated on every screen.

## Accounts and mentee data
- Sign-in and sign-up share `src/routes/auth.tsx`; every signed-in screen lives under `src/routes/_authenticated/`, whose `route.tsx` redirects to `/auth` without a session. Why: one gate, per the Supabase Auth route rules.
- Browser Supabase calls use `src/integrations/supabase/browser-client.ts` (session persisted in localStorage). Why: the generated client can lose storage during SSR, which forced re-login on every visit.
- `_authenticated/route.tsx` checks the session only; each portal has its own layout route beside it that gates on that portal's data. Why: one account may open the mentee screens, the mentor portal, the admin portal, or more than one of them.
- `_authenticated/mentee.tsx` loads the user's `mentee_users` row and shows the completion form until it has a full name and enough interests, then provides it through `useMenteeProfile()`. Why: accounts created without sign-up answers still end up with complete data.
- The `mentee_users` row is created by the `on_auth_user_created` trigger from the sign-up metadata (`name` / `interests`); the browser also upserts on completion (and on sign-up when a session exists). Why: with email confirmation on there is no session right after sign-up, and cutovers may miss the trigger row.
- Form rules and the interest list live in `src/lib/mentee-profile.ts`. Why: sign-up, completion and tests share one definition.

## Mentor portal
- `_authenticated/mentor.tsx` loads the user's `mentor_users` row (keyed by the account id) plus nested `mentor_bots`, shows the application form until the mentor row exists, then a waiting screen until `status=active` and bot `verified`, then a privacy-agreement step (`MentorPrivacyAgreement` → RPC `mentor_accept_privacy`) until `privacy_accepted_at` / `privacy_version` match, then provides data through `useMentor()`; shared mentor pieces live in `src/components/mentoo/mentor.tsx`. Why: Twin Vault/Profil open only after admin approval and privacy consent (step 2).
- Privacy policy copy lives in `src/lib/mentor-privacy.ts` (notes year-2 renewal of 3000 mentor coins; UI/payment not built yet). Why: consent is required after verify, not on the initial application.
- `/auth?tujuan=mentor` is the same sign-in page aimed at the mentor portal: sign-up asks for email and password only and returns to `/mentor`. Why: mentor details are collected by the application form, not at sign-up.
- Mentor form, CV and Twin Vault rules live in `src/lib/mentor-profile.ts`; the CV is one PDF per mentor in the private `mentor-cv` bucket (`cv_url` stores the path). Why: the browser check alone can be bypassed.
- `mentor_users.status` is not writable by the mentor (column-level grants). Why: verification is decided by Mentoo, not by the applicant. Manual SQL for wallets + verify RPCs: `sql/mentor_access_and_revenue.sql`.
- Twin Vault settings live on `mentor_bots`; document entries live in `knowledge` (title, type file|text, content, file_url, extracted_text JSON, is_enabled) keyed by `mentor_bot_id`, files in private bucket `mentor-knowledge`; the entry cap is enforced by a database trigger. Why: the Twin Vault must persist reference docs the bot can read.
- Manual SQL for the knowledge table: `sql/knowledge_table.sql`. Why: Lovable owns migrations; run this in the Supabase SQL Editor.
- A mentee must unlock a mentor before chatting: unlocking (confirmation dialog, `MentorAction` in `src/components/mentoo/unlock.tsx`) adds the bot id to `mentee_users.my_mentors`; Cari Mentor splits "Mentor Saya" (unlocked) from "Semua Mentor" (locked); `/mentee/chat` has no tab-bar entry and redirects to Cari Mentor without `?bot=`. Why: chat access is gated by unlocking, and the page is only reached from a mentor's Chat button.
- Chat lives in `chat_sessions` / `chat_messages` via `src/lib/chat.ts`; mentee chat, mentor Insight/Riwayat, and `my_mentors` read/write those rows. Why: history and insight must come from the database.
- Manual SQL for mentor reading mentee names in Riwayat: `sql/chat_access_extras.sql`. Why: Lovable owns migrations; mentors otherwise cannot SELECT other `mentee_users` rows.
- Mentor Insight stats take the larger of the live `chat_sessions` figures and the stored `mentor_bots.total_chats` / `total_mentees`. Why: legacy mentors only have stored totals, no session rows.
- Manual SQL: `sql/mentor_login_accounts.sql` creates `auth.users` logins for every `mentor_users` email (passwords `mentoo1`, `mentoo2`, … by `created_date`). The portal finds the mentor row by `id = auth.uid()`, so the mentor id must equal the account id (`v_rekey` re-keys non-uuid ids). Why: Lovable owns migrations; seeded mentors need working logins.
- Manual SQL (run once): `sql/migrate_to_new_tables.sql` renames the old tables to `legacy_*` (inaccessible to the app) and recreates every table under its normal name with the data copied, real foreign keys and unique text ids (`gen_random_uuid()::text`; mentee/mentor ids = auth account id). The app only reads and writes the new tables; never query `legacy_*`. Why: the legacy tables hold inconsistent ids and no relations.
- Manual SQL: `sql/reset_to_original_schema.sql` wipes every Mentoo table (incl. `legacy_*`) and recreates them with the original uuid schema, while keeping `auth.users` accounts. Why: full reset between migrations; after this, never re-run the uuid→text scripts.
- Schema reference SQL (manual run): `sql/mentoo_schema_v2.sql`. Why: Lovable owns migrations; the app expects the v2 tables.
- Manual SQL after ids became `text`: `sql/uuid_to_text.sql`, then `sql/relations_and_id_format.sql` (foreign keys added NOT VALID, ids of `mentor_bots` / `chat_sessions` / `chat_messages` / `knowledge` default to `mentoo_next_id()` which continues the existing id format). Why: the app's nested selects need the foreign keys, and new ids must match the ids already in the database.

- "Afiliasi Perguruan Tinggi" is a searchable picker (`src/components/mentoo/university-picker.tsx`) fed by the open Hipolabs Universities API through `src/lib/universities.ts`, with a bundled fallback list; a name not in the list may still be used. Why: the API covers only part of Indonesia's universities, so pick-only would block mentors.

- Every portal (mentee Profil, mentor and admin sidebars, mentor application form) shows `PortalExit` from `src/components/mentoo/portal-exit.tsx`: "Halaman Utama" links straight to `/`, "Keluar" asks for confirmation before signing out (`useSignOut` lives in the same file). Why: one place for the two exit options.

- Mentor profile photo: stored in the public bucket `mentor-photos` under `<account id>/profil-<timestamp>.<ext>`, URL in `mentor_bots.photo_url`; `replaceMentorPhoto` (`src/lib/mentor-photo.ts`) uploads the new file, saves the URL, and only then deletes the older files in that folder (also removed when the mentor profile is deleted). `Avatar` takes `src` and falls back to the initial. Why: a failed upload must never leave the mentor without a photo, and old files must not pile up in the bucket.
- Mentor password change needs admin approval: the mentor asks on Profil (`PasswordChangeCard` in `src/components/mentoo/password-change.tsx`), the admin approves/rejects in Kelola Mentor (`PasswordRequestsCard`), then the mentor sets the new password via the RPC `mentor_set_new_password`, which writes only the bcrypt hash to `auth.users.encrypted_password` (the old hash is overwritten; no plaintext is stored anywhere). Requests live in `mentor_password_requests` (written only through RPCs; helpers in `src/lib/mentor-password.ts`). Why: Supabase keeps passwords only as hashes in Auth, and approval must be enforced in the database.
- Manual SQL: `sql/mentor_photo_and_password.sql` (bucket, policies, request table, RPCs); optional `sql/mentor_password_lock.sql` (trigger that blocks mentors from changing their password through the Auth API without approval; also blocks the email "forgot password" flow for mentor accounts). Why: Lovable owns migrations; without the lock the approval is only enforced by the app.

- Twin Vault "Basis Pengetahuan" (`src/components/mentoo/knowledge.tsx`): the mentor first picks Teks or File; File accepts several PDF/DOCX/XLSX at once (max 10 entries per mentor in total, 10 MB each; title = file name). Files live in the private bucket `mentor-knowledge`; replacing a file, deleting an entry, or deleting the mentor profile removes the old file from the bucket via the Storage API (`src/lib/knowledge-storage.ts`). Why: the bucket must not fill with orphaned files. Manual SQL: `sql/knowledge_xlsx_bucket.sql` (allows xlsx in the bucket).

## Admin portal
- `_authenticated/admin.tsx` is a layout for `/admin`; shared shell lives in `src/components/mentoo/admin.tsx`. Why: admin screens share one sidebar.
- `/auth?tujuan=admin` is the same sign-in page aimed at the admin portal: sign-up asks for email and password only and returns to `/admin`. Why: there is no separate admin onboarding form yet.
- Dashboard and Kelola Mentor load all `mentor_users` (+ nested `mentor_bots`) only when `is_mentoo_admin()` is true (`admin_users` table). Why: RLS otherwise only returns the signed-in mentor’s own row.
- Manual SQL: `sql/admin_read_access.sql` — run it; first signed-in account can call `bootstrap_mentoo_admin()` when `admin_users` is empty, otherwise INSERT by email. Why: Lovable owns migrations; admin read must be granted explicitly.
- Manual SQL: `sql/admin_mentor_verify.sql` — `admin_set_mentor_active` / `admin_set_mentor_verified` for Kelola Mentor (required before mentees see them in Cari Mentor). Why: column grants block browser updates to `status` / `verified`.
- The admin portal is only for `boss@gmail.com` (`src/lib/admin-access.ts`): `/auth?tujuan=admin` has no sign-up, never auto-redirects an existing session, rejects other emails before signing in, and re-checks `is_mentoo_admin()` after sign-in; `_authenticated/admin.tsx` only lets the admin in when a per-tab `sessionStorage` marker set by that sign-in exists (cleared on "Halaman Utama", "Keluar" and tab close). Why: the portal must ask for an admin sign-in on every visit. Manual SQL: `sql/admin_set_boss_gmail.sql` (creates/updates that Auth account with password `mentoo2026`, keeps only that row in `admin_users`, locks `is_mentoo_admin()` / `bootstrap_mentoo_admin()` to that email).
- The homepage nav includes an Admin button to `/admin`. Why: the portal must be reachable from the landing page like mentee and mentor.
