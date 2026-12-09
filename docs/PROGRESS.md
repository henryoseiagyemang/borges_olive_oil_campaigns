# Project Progress

Status legend: ✅ done · 🟡 in progress · ⬜ not started · ⚠️ blocked/needs input

| Phase | Status | Notes |
|---|---|---|
| 0 · Docs & scaffold | ✅ | 2026-12-08 |
| 1 · Foundation: auth & users core | ✅ | 2026-12-08. Migration live on the production project |
| 2 · Campaigns & weeks | ✅ | 2026-12-09. Migration live; admin screens need a hands-on check by a super admin |
| 3 · Participants | ✅ | 2026-12-09. Migration live; portal and admin screens need a signed-in check |
| 4 · Submissions & moderation | ✅ | 2026-12-10. Migration live; upload and moderation screens need a signed-in check |
| 5 · Gallery & profiles | ✅ | 2026-12-10. Migration live; needs approved entries to see it with real content |
| 6 · Voting engine | ✅ | 2026-12-10. Migration live; real Turnstile keys and a live vote still to do |
| 7 · Leaderboard engine | ✅ | 2026-12-10. Migration live; needs real votes to see rankings |
| 8 · Media library & exports | ✅ | 2026-12-10. Migration live; first real export to try |
| 9 · Notifications UI | ✅ | 2026-12-11. Migration live |
| 10 · Analytics & reports | ✅ | 2026-12-11. Migration live; charts fill in once real votes and entries exist |
| 11 · Users & settings | ✅ | 2026-12-12. Migration live; a signed-in check of the new screens is still to do |
| 12 · Hardening & release | ✅ | 2026-12-13. Migration live; deploying to Vercel and the signed-in release checklist (docs/DEPLOYMENT.md §7) remain |

---

## Phase 0 · Docs & scaffold (2026-12-08)

**Delivered**
- Design documents [01 FRD](01-functional-requirements.md), [02 Database](02-database.md), [03 Permissions](03-permissions.md), [04 Screens](04-screens-navigation.md), [05 Architecture](05-architecture.md), [06 Roadmap](06-roadmap.md) and [07 Security](07-security.md).
- Next.js 16.5 (App Router, Cache Components, Turbopack), TypeScript strict, Tailwind v4, shadcn/ui (Radix, nova style).
- Borges design system in `src/app/globals.css`:
  - brand primitives (yellow `#FFCC00`, red `#C8102E`, olive `#3F7A35`, ink, cream) mapped to semantic tokens;
  - light and dark modes;
  - Fraunces display type and Plus Jakarta Sans for UI;
  - arched-banner and olive-divider motifs;
  - support for reduced motion.
- Logo at `public/brand/borges-logo.jpg`, wrapped in the `BorgesLogo` component.
- Supabase CLI project (`supabase/config.jsonc`):
  - email confirmation required;
  - password policy of at least 8 characters with letters and digits;
  - secure password change;
  - Turnstile captcha;
  - storage limit of 2 GiB.
- Zod-validated environment: `src/lib/env.ts` (public) and `src/lib/env.server.ts` (server-only).
- Supabase clients: browser, server (cookies), admin (service role, `server-only`), plus the session refresh in `proxy.ts`.
- Security headers and CSP in `next.config.ts`.
- ESLint rule that blocks importing the service-role client or server secrets outside `server/` modules and API routes.
- Tooling: Vitest (unit + db projects), Playwright, Prettier.

**Decisions and deviations from the plan**
- **npm instead of pnpm**, because pnpm is not installed on the dev machine. Scripts are identical.
- **Database tests run on PGlite (Vitest) instead of pgTAP.** Docker is not installed, so the local Supabase stack can't run yet. The PGlite harness (`tests/db/harness.ts`) applies the *real* migrations with a stub for Supabase auth and roles, so RLS and RPC behaviour is tested in CI without Docker. pgTAP-equivalent coverage lives there.
- **`src/types/database.ts` is hand-maintained** in `supabase gen types` format until `npm run db:types` can run against a local stack.

## Phase 1 · Foundation: auth & users core (2026-12-08)

**Database:** migration `supabase/migrations/20261208000100_foundation.sql`.
- Enums: `app_role`, `account_status`, `notification_channel`, `delivery_status`.
- Tables: `profiles`, `user_roles`, `platform_settings` (seeded), `audit_logs`, `notifications`, `notification_preferences`, `notification_deliveries` (outbox), `scheduler_events`.
- Triggers:
  - `handle_new_user` creates a profile on sign-up;
  - `handle_user_updated` mirrors email and verification;
  - `set_updated_at`.
- Helpers: `is_super_admin`, `is_active_user`, `is_staff`. All are SECURITY DEFINER with `search_path=''` and minimal grants.
- RPCs:
  - `grant_super_admin`, `revoke_super_admin` (the last admin is protected);
  - `set_account_status` (a reason is required to suspend; you can't change your own status);
  - `bootstrap_super_admin` (service role only);
  - `mark_notifications_read`.
- Internal functions: `emit_notification` (respects preferences and writes outbox rows per configured channel) and `write_audit`.
- RLS is on for every table:
  - users can see and edit only their own profile, and column grants limit which fields they can change;
  - roles and notifications are read-only, and writes go through RPCs;
  - anon can read only public settings.
- Realtime publication for `notifications`.
- `supabase/seed.sql` creates local users for admin, participant and voter (password `Borges2026!`).

**App**
- Auth module (`src/modules/auth`):
  - register, login, forgot/reset password and profile edit;
  - React Hook Form + Zod with server-side re-validation;
  - Turnstile on every auth form;
  - friendly mapping of auth errors;
  - no account-enumeration leaks.
- `/auth/confirm` handles both PKCE `code` and `token_hash` email links, with open-redirect protection (`safeNext`).
- Guards: `getSessionUser`, `requireUser`, `requireStaff`, `requireSuperAdmin`. They verify the JWT with `getClaims()` and read roles from the database.
- Shells:
  - public site (header, user menu, footer, branded home);
  - auth layout (yellow brand field);
  - participant portal (dashboard, profile, notifications);
  - admin (collapsible sidebar, top bar with notification bell, KPI overview built from real counts).
- Notifications core: list, unread count, mark all read.

**Tests:** `npm test` gives 38 passing tests.
- `tests/db/foundation.test.ts` (21 tests):
  - profile bootstrap and verification sync;
  - profile RLS (anon denied, own-row only, column protection, cross-user writes blocked);
  - role escalation blocked;
  - audit on grant;
  - last-admin protection;
  - suspended admins lose rights;
  - suspension requires a reason;
  - notification isolation and preferences;
  - settings visibility.
- `tests/unit/auth-schemas.test.ts` (17 tests): validation rules, the open-redirect guard, and error mapping that hides internal database messages.

**Verified:** `npm run typecheck`, `npm run lint` and `npm run build` pass. A production smoke test:
- `/`, `/login`, `/register` and `/verify-email` return 200;
- `/portal` and `/admin` redirect to `/login?next=…`;
- CSP and frame headers are present;
- screenshots were reviewed in light/desktop and dark/mobile.

**Not yet verified (needs the hosted project):** a real sign-up email round trip, Turnstile with Supabase Auth, the Realtime publication, and the Supabase advisors. Follow [HOSTED-SETUP.md](HOSTED-SETUP.md) §9.

**Deferred by design:** `campaign_admins` moved to Phase 2, because it needs `campaigns`. `is_staff()` currently means "super admin" and is redefined in Phase 2.

## Change · Hosted Supabase instead of Docker (2026-12-08)
The team chose to develop against a hosted Supabase project instead of a local Docker stack.
- New guide: [HOSTED-SETUP.md](HOSTED-SETUP.md) covers link, push, auth config, SMTP, keys, first admin, MCP and the verification checklist.
- Scripts: `db:link`, `db:status`, `db:push`, `db:types` (now `--remote`), `config:diff`, `config:push`, `functions:deploy`. Removed `db:start` and `db:reset`.
- `supabase/config.jsonc`: `site_url` and the redirect URL now come from `supabase/.env` (`SUPABASE_AUTH_SITE_URL`, `SUPABASE_AUTH_REDIRECT_URL`), so `config push` never sends localhost settings to a deployed environment by accident.
- `supabase/seed.sql` is marked local-only. The first admin on hosted is created with `supabase/snippets/bootstrap-super-admin.sql`.
- `.env.example` and `.env.local` now hold hosted placeholders (publishable/secret key naming).
- The database test strategy is unchanged: PGlite runs locally and in CI; the hosted project is checked with Supabase advisors via the MCP.

## Change · Single production project (2026-12-08)
Decision: the one hosted Supabase project is the production database; its default branch is used live. No dev project and no Supabase Branching. Development runs against it under the safety rules in [HOSTED-SETUP.md](HOSTED-SETUP.md) (PGlite tests before every `db:push`, forward-only migrations, backups before risky changes, no seed, test data cleaned before launch).

## Deploy · Foundation migration pushed to production (2026-12-08)
- `20261208000100_foundation.sql` applied to the hosted project (`db push --remote`, no seed). Local and remote migration history match.
- Live checks with the publishable key: anon reads only the 3 public settings and is denied `profiles`, `user_roles` and `emit_notification` (42501), matching the PGlite tests.
- `src/types/database.ts` is now **generated** from the live schema (`npm run db:types`); the hand-written version is retired.
- Scripts now pass `--remote`, because CLI v3 defaults to the local stack and deprecates `--linked`.
- Still to verify by hand: the sign-up email round trip, bootstrap of the first super admin, and the CAPTCHA once it's enabled.

## Change · Anonymous voting (2026-12-08)
Decision: **voters do not sign up.** Accounts are only for participants and staff. Voting is anonymous and device-based (chosen over per-vote email or SMS codes for lowest friction).
- Design updated in docs 01 (AUTH-2, VOT-1/2/5/7, new VOT-10/11, vote-integrity NFR), 02 (`votes.voter_key`/`voter_user_id`/`ip_net_hash`, new IP-cap settings, `voter_verification`), 03 (anon can vote), 04 (removed `/portal/votes`), 05 (vote flow now a Next.js route handler with a signed device cookie instead of an Edge Function), 07 (S2 re-rated as an accepted residual risk with layered mitigations) and HOSTED-SETUP (voting secrets live in Vercel).
- The trade-off is recorded: anyone can vote again by clearing cookies or switching browser/network. Turnstile on every vote, per-device/IP/network caps and anomaly review with bulk invalidation limit this. Upgrade path: switch `voter_verification` to email or SMS codes.
- UI copy updated (home, login, register, verify-email) so it no longer says you need an account to vote.
- No database change: voting tables are built in Phase 6.

## Change · Google sign-in only (2026-12-08)
Decision: participants and staff sign in **with Google only**, so no SMTP email provider is needed. Voters still don't sign in.
- `supabase/config.jsonc`: Google provider enabled (credentials via `supabase/.env`), email provider **disabled**, auth CAPTCHA off (it doesn't apply to OAuth; Turnstile stays for votes).
- App: new `GoogleSignInButton` (browser PKCE OAuth to `/auth/confirm`); `/login` and `/register` rebuilt around it; `/auth/confirm` now handles provider errors (cancelled or failed). Removed the email/password forms and the `/forgot-password`, `/verify-email` and `/reset-password` pages, plus the password section of the profile page.
- The existing `handle_new_user` trigger creates the profile from Google's `full_name`, with the email already verified, so no migration was needed.
- Docs: HOSTED-SETUP §4 now covers Google Cloud OAuth client setup; FRD AUTH-1–4, screens and security S14 updated.
- Tests: 31 passing (password-form schema tests removed with the forms). Build passes; `/forgot-password` now returns 404.
- **To do (user):** create the Google OAuth client, add the credentials, run `npm run config:push`, then sign in and bootstrap the super admin.

## Deploy · Auth config pushed to production (2026-12-08)
- `config push --remote` applied **auth only**: Google provider enabled (client ID and secret from `supabase/.env`), email provider disabled, redirect URLs set. Verified live: `/auth/v1/settings` reports `google: true, email: false`, and `/authorize?provider=google` redirects to Google with the client ID.
- Before pushing, `supabase/config.jsonc` was aligned with the live project so the push wouldn't change anything else: pooler 15/200, storage limit 50 MiB, vector storage off, and **authenticator-app MFA kept enabled** (the CLI defaults would have disabled it).
- ⚠️ **Upload size:** the project's global storage limit is **50 MiB** (Free plan). Phase 4 video uploads need a larger limit, which means the Pro plan (then raise `storage.file_size_limit`) or videos kept under 50 MB.

## Phase 2 · Campaigns & weekly themes (2026-12-09)

**Database:** migration `supabase/migrations/20261209000100_campaigns.sql`, pushed to production.
- Enums: `campaign_role`, `campaign_status`, `week_status`, `media_kind`.
- Tables:
  - `campaigns`: start, end and duration are **derived from its weeks** by a trigger;
  - `campaign_admins`: campaign-scoped staff, with moderator permissions;
  - `campaign_settings`: voting rules validated by `is_valid_voting_rules`, anonymous-voting IP caps, media defaults, rules lock;
  - `campaign_weeks`: date-window checks, and a deferrable unique week number.
- Helpers: `has_campaign_role`, `is_campaign_admin`, `is_campaign_staff`, `can_edit_voting`. `is_staff()` now includes campaign staff.
- RPCs, all audited:
  - campaigns: `create_campaign_with_weeks` (generates N weeks; default windows are submissions on days 1–5 and voting on days 5–7), `update_campaign`, `reschedule_campaign` (drafts only), `set_campaign_status` (publish, pause, resume, end early, archive, cancel with a reason), `delete_campaign` (soft; draft or cancelled only; super admin);
  - settings: `update_campaign_settings` (voting changes need `can_edit_voting` and lock after the first vote, except for super admins);
  - weeks: `update_campaign_week`, `add_campaign_week`, `delete_campaign_week` (future weeks only, with renumbering), `reorder_campaign_weeks` (themes move; dates and numbers stay in order), `set_week_status` (publish, unpublish, close submissions, open voting, close voting);
  - staff: `assign_campaign_staff` and `remove_campaign_staff` (super admin; by Google email), `list_campaign_staff`.
- **Schedule model:** week status is derived from its timestamps and only moves forward. Manual actions move the timestamp to now(). `apply_campaign_schedule` and `run_scheduler` are idempotent; **pg_cron runs `run_scheduler()` every 5 minutes** (verified on production).
- Notifications:
  - `campaign_published` goes to everyone;
  - `registration_opened` goes to everyone, deduplicated, and is skipped when the campaign is published into an already-open registration;
  - `campaign_completed` goes to staff.
- RLS:
  - the public sees non-draft, non-cancelled campaigns and their non-draft weeks;
  - staff see only their own campaigns (admin of A can't see B);
  - all writes go through RPCs.
- Storage: **`campaign-assets` is a public bucket** (images only, 10 MB). Only the campaign's admins can write under `{campaign_id}/`, and object names are random UUIDs. *This differs from the plan's "all private" design:* these are public marketing images, and public URLs make them cacheable by the CDN. Entry media stays private (Phase 4).

**App**
- `src/modules/campaigns` (it includes the weekly-themes module): Zod schemas, with form and API variants for local and ISO dates; status metadata and action rules that mirror the database; staff queries (React `cache`); **cached public queries** (`"use cache"`, tagged `campaigns`, refreshed with `updateTag` after every admin change); server actions.
- Admin:
  - `/admin/campaigns` list;
  - `/admin/campaigns/new` create form (super admin);
  - campaign detail with tabs: **Overview** (facts, details form, banner and thumbnail upload), **Weeks & themes** (edit in a side panel, theme image, status actions, reorder, add and remove), **Settings** (voting rules and IP caps, media defaults, lock notice), **Staff** (assign and remove by Google email).
  - Header status actions with confirmation dialogs; cancelling requires a reason.
- Public:
  - `/campaigns` (Happening now / Coming soon / Past);
  - `/campaigns/[slug]` (banner hero, this week's theme with a live countdown, about section, terms, week timeline with done / current / upcoming markers);
  - the home page shows live themes and open campaigns;
  - header "Campaigns" link;
  - `/register` honours `?next=`.
- Shared: `form-fields` (text, textarea, switch, select, checkbox group), `StatusBadge`, `ClientOnly` (for time-zone-dependent forms), `PageSkeleton`; friendly messages for named CHECK constraints in `fromDb`.

**Tests:** 75 passing.
- `tests/db/campaigns.test.ts` (28 tests):
  - creation, slugs and date rules;
  - draft privacy;
  - cross-campaign isolation;
  - no direct writes;
  - staff assignment;
  - publish fast-forward and notification deduplication;
  - scheduler idempotency;
  - the manual week action cycle;
  - pause and resume;
  - cancel, delete and restrictions;
  - editing one week, constraint errors, reorder, add and remove;
  - moderator voting permissions, rules validation and lock;
  - storage folder isolation.
- `tests/unit/campaigns.test.ts` (16 tests).

**Verified:**
- typecheck, lint and build pass;
- on production, the cron job is active and the bucket has the right config; anon sees no drafts and can't call the admin RPCs;
- the dev server serves `/`, `/campaigns` and `/register?next=` without errors; `/admin/campaigns` redirects when signed out.

**Known limitations**
- Unknown slugs show the not-found page with `noindex`, but the HTTP status is 200, because streamed metadata starts the response early.
- Notifying *participants* when a week is published or voting opens arrives in Phase 3, which adds the participant audience.
- Not yet clicked through by a signed-in super admin: create, edit, publish and the image uploads.

## Phase 3 · Participants (2026-12-09)

**Database:** migration `supabase/migrations/20261209000200_participants.sql`, pushed to production.
- `participation_status` enum.
- `participants`: one per user, with a unique sequential `BRG-000001` number.
- `campaign_participants`: terms acceptance time, disqualification reason/by/at, and withdrawal.
- Helpers: `current_participant_id`, `is_staff_of_participant` and `is_staff_of_user`. They're SECURITY DEFINER so the RLS policies don't recurse.
- RPCs, all audited:
  - `become_participant`: phone required, idempotent;
  - `join_campaign`: requires a participant profile, an active account, accepted terms, a public campaign and an open registration window; idempotent; a withdrawn participant can re-join; a disqualified one can't;
  - `withdraw_from_campaign`;
  - `disqualify_participant` and `reinstate_participant`: campaign admin only, reason required, the participant is notified;
  - `admin_list_participants`: SECURITY INVOKER search by name, email or number, filtered by campaign and status, paginated with a total.
- Notifications: `notify_campaign` gained a `participants` audience. `apply_campaign_schedule` now tells active participants when a week opens (`week_published`), when voting opens (`voting_opened`) and when the campaign ends. Each is deduplicated.
- RLS:
  - participants see only their own records;
  - campaign staff see the participants, and their profiles, of their own campaigns only;
  - all writes go through RPCs.
- Storage: public `avatars` bucket (5 MB, images). Users can write only under `{user_id}/`, and a trigger stops a profile pointing at someone else's file.

**App**
- `src/modules/participants`: schemas, queries, actions and components:
  - become-participant form;
  - join dialog with scrollable terms and an acceptance checkbox;
  - leave dialog;
  - avatar uploader;
  - search filters kept in the URL;
  - paginated participants table;
  - disqualify/reinstate with a reason.
- `src/modules/users/server/actions.ts` → `setAccountStatus`. The RPC enforces super-admin rights and audits the change; then the service-role Auth API **bans or unbans the login**, so suspended users are signed out everywhere.
- Portal:
  - the dashboard shows the participant number and this week's theme for each joined campaign;
  - `/portal/become-participant`;
  - `/portal/campaigns` (joined campaigns with status, disqualification reason and leave; open campaigns with join; `?join=slug` opens the join dialog straight away);
  - the profile page has photo upload;
  - a "Campaigns" nav item.
- Public: "Take part" on a campaign page now goes to `/portal/campaigns?join=slug`. Signed-out visitors go through Google sign-in first.
- Admin:
  - "Participants" in the sidebar → `/admin/participants` (search, campaign and status filters, pagination);
  - `/admin/participants/[id]` (profile, contact details, account suspend/reinstate for super admins, per-campaign participation with disqualify/reinstate, and a history timeline);
  - a new **Participants** tab on each campaign.
- Shared `ReasonDialog` for actions that must record a reason.

**Tests:** 93 passing.
- `tests/db/participants.test.ts` (14 tests):
  - numbering and idempotency;
  - phone required;
  - own-row visibility;
  - no direct inserts;
  - join rules (terms, profile, closed registration, draft campaign, suspended account);
  - withdraw and re-join;
  - staff seeing only their own participants and their profiles;
  - search and filters scoped by RLS;
  - disqualify permissions and reason, notification, re-join blocked, reinstate;
  - voting-opened notifications to participants exactly once;
  - avatar folder isolation and path guard.
- `tests/unit/participants.test.ts` (4 tests).

**Verified:** typecheck, lint and build pass; on production, anon is denied the new tables and RPCs, and the avatars bucket has the right config; the dev server redirects the new protected routes when signed out, with no log errors.

**Not yet verified with a real session:** become participant → join → leave; admin search, disqualify and suspend. Suspending uses `SUPABASE_SERVICE_ROLE_KEY` from `.env.local`, which must be the real secret key.

## Decision · Video uploads on the Free plan (2026-12-09)
Supabase Free caps uploads at 50 MB. Decision: **compress videos in the participant's browser** (WebCodecs, e.g. via Mediabunny; MP4/H.264 up to 720p, bitrate sized from duration to land ≤ 45 MB) and add a **per-week maximum video length, default 90 seconds**. Small videos upload untouched. Unsupported browsers fall back to a clear "trim your video" message. The stored file is the compressed version (no full-quality original). Server-side limits are unchanged. Implemented in Phase 4.

## Phase 4 · Submissions & moderation (2026-12-10)

**Database:** migration `supabase/migrations/20261209000300_submissions.sql`, pushed to production.
- `submission_status` enum.
- Tables:
  - `submissions`: one per participation per week (unique while not deleted), rejection reason required;
  - `submission_media`: type and MIME checks, denormalised IDs for the media library;
  - `moderation_logs`: append-only;
  - `submission_exceptions`: late-submission extensions.
- `campaign_weeks.max_video_seconds` (default **90**) and `campaign_settings.default_max_video_seconds`.
- Rule helpers: `can_submit_for_week` (window or unexpired extension, active participation and account, running campaign), `owns_submission`, `submission_is_public` (approved, participant not disqualified, campaign public), `can_upload_submission_object` and `can_read_submission_object` (storage paths `{campaign}/{week}/{cp}/{submission}/…`).
- RPCs:
  - `create_submission`: idempotent; resumes drafts and rejected or withdrawn entries;
  - `update_submission`, `remove_submission_media`;
  - `register_submission_media` (**service role only**): checks owner, path prefix, that the object exists with its *stored* size and type, allowed media, file size, count limits and video length;
  - `submit_submission`: needs at least one file; notifies the participant;
  - `withdraw_submission`: not once approved;
  - `transition_submission`: staff state machine pending→approved/rejected/flagged, approved→flagged, flagged→approved/rejected; reason required for reject and flag; notifies on approve and reject; logged;
  - `grant_submission_exception`: campaign admin; notifies the participant;
  - `moderation_queue`: SECURITY INVOKER, oldest first, with media.
- `update_campaign_week` was redefined to accept `max_video_seconds`.
- RLS:
  - owners and campaign staff see entries;
  - the public sees only `approved` entries of active participants in public campaigns (flagging or disqualifying hides them immediately);
  - no direct writes.
- Storage: **private `submissions` bucket** (50 MB, the image and video types). Owners can upload or delete only inside their own editable entry while the window is open. Reads: owner, staff, or anyone for approved entries (for signed URLs).

**Media pipeline (browser → storage → server check)**
- `src/lib/media/video.ts` uses Mediabunny (WebCodecs) to check the duration against the week's limit and pass videos of 45 MB or less untouched. Otherwise it re-encodes to **H.264 MP4 at up to 720p** (VP9/WebM fallback when H.264 isn't available) at a **constant** bitrate sized from the duration. If the result overshoots, it retries once at 480p with a bitrate scaled to the overshoot. Every failure gives a clear message.
- `src/lib/media/images.ts`: WebP thumbnails (JPEG fallback), downscaling of photos over the size limit, and video poster frames.
- `src/lib/media/upload.ts`: resumable TUS uploads (6 MB chunks) straight to Supabase Storage with the user's token.
- `finalizeMedia` server action: reads the first 64 bytes (`sniffMime` magic numbers) of the uploaded file and thumbnail and deletes them if they don't match, then calls `register_submission_media` with the service role. *This differs from the plan, which had an Edge Function `finalize-media`:* a server action gives the same guarantees with no Deno deployment.

**App**
- Portal:
  - **Submit** (open weeks per joined campaign, countdown, media rules, start or continue an entry);
  - **My entries** (covers, status, feedback);
  - the entry page (theme instructions; drag-and-drop uploader with per-file prepare, compress, upload and check progress; media grid with remove; details form; submit or resubmit and withdraw; feedback; history).
- Admin:
  - **Moderation** (status tabs To review / Flagged / Approved / Changes requested, campaign filter, oldest-first cards with photos and videos, approve, request changes with a reason, flag with a reason);
  - a pending-review count badge in the sidebar;
  - **Extend deadline** on the participant page;
  - **Max video length** in the week editor.

**Tests:** 121 passing.
- `tests/db/submissions.test.ts` (16 tests):
  - drafts and idempotency;
  - non-participant and closed-week rejection;
  - no direct writes;
  - storage folder isolation;
  - server-only registration;
  - a missing object is rejected;
  - size, count and 90-second limits;
  - file visibility (owner, staff, not others or anon);
  - submit needs media and notifies;
  - moderation permissions and reasons;
  - the queue is scoped to staff;
  - reject → fix → resubmit → approve makes it public, with the full log;
  - invalid transitions blocked;
  - flag and disqualify hide entries;
  - late-submission extensions.
- **New `browser` test project:** Vitest browser mode in real headless Chromium. `tests/browser/video.test.ts` compresses a heavy 1080p clip (11.9 MB → 0.99 MB H.264 720p, inside its budget), passes small videos through, rejects over-length and non-video files.
- `tests/unit/sniff.test.ts` covers magic-number detection.

**Verified:** typecheck, lint and build pass; on production, the bucket is private at 50 MB, anon sees no unapproved entries, and the media registration RPC is hidden from API roles; new protected routes redirect when signed out, with a clean log.

**Not yet verified with a real session:** uploading from a phone (especially iPhone Safari WebCodecs), moderation actions, extensions.

## Phase 5 · Public gallery & participant profiles (2026-12-10)

**Database:** migration `supabase/migrations/20261210000100_gallery.sql`, pushed to production. These are read-only SECURITY DEFINER functions, executable by anon, that return **only public-safe fields** (display name, avatar, participant number, bio; never email or phone) for approved entries in public campaigns:
- `public_gallery`: filters for week, media type and search (name, number or title); keyset pagination on (approved_at, id); cover media per entry;
- `public_entry`: one entry with its media list and context;
- `public_participant`: a profile is visible only with an active participation in a public campaign; lists approved entries;
- `public_media_object`: storage paths for public media only.

Also adds the index `submissions_public_gallery_idx`.

**Media delivery:** `GET /media/{id}[?v=thumb]` resolves the file as anon (only public media resolves), then **302-redirects to a 1-hour signed URL**, with the redirect cacheable for 50 minutes. Public pages can therefore be cached without embedding expiring links, and nothing unapproved is reachable. Unknown or invalid IDs return 404.

**App:** `src/modules/gallery`.
- Cached public queries (tagged `campaigns`, so moderation and admin changes refresh them).
- `loadGalleryPage` and `loadPublicEntry` server actions.
- Components:
  - `GalleryGrid`: responsive grid, IntersectionObserver infinite scroll, quick-view lightbox;
  - `EntryViewer`: photo/video stage, previous/next, thumbnail strip, keyboard arrows;
  - `GalleryFilters`: All/Photos/Videos, week, search, kept in the URL;
  - `EntryCardContent`, `LatestEntries`.
- Pages:
  - `/campaigns/[slug]/gallery`;
  - `/entries/[id]` (shareable, with Open Graph image);
  - `/p/[participantNumber]` (avatar, bio, campaigns, entries).
- The campaign page gained "View gallery" and "Latest entries"; the home page shows the latest entries per running campaign.
- Vote buttons and vote totals are deliberately **not** shown yet: they arrive with the voting engine (Phase 6), to avoid non-functional controls.

**Tests:** 127 passing. `tests/db/gallery.test.ts` (6 tests):
- approved-only, newest first, no private fields;
- type, week and text filters;
- cursor pagination;
- pending entries and media hidden;
- profile without contact details;
- disqualification removes entries and the profile.

**Verified:**
- build, lint and tests pass;
- on production, the functions return null for unknown or unapproved items;
- `/media` gives 404 for unknown or invalid IDs;
- unknown entries, profiles and gallery slugs show the not-found page with `noindex` (HTTP 200, the same streaming limitation as Phase 2).

**Not yet seen with real content:** needs at least one approved entry on production.

## Phase 6 · Voting engine (2026-12-10)

**Database:** migration `supabase/migrations/20261210000200_voting.sql`, pushed to production.
- `votes`: `voter_key` is `u:{user}` or `d:{salted device hash}`; IP, network and user agent stored only as salted hashes; status; strategy `dedupe_key` under a **partial unique index** (valid votes only); suspicious flags; invalidation reason/by/at.
- `vote_audit_logs`: append-only; **every attempt, accepted or rejected, with a reason code**.
- `rate_limit_hits`: fixed windows, pruned after 2 days.
- `participant_week_tallies`: maintained **only** by the `apply_vote_tally` trigger (+1 on cast, ±1 on invalidate/restore). No API role can write it. Readable publicly only when the campaign shows totals; staff can always read it. Added to the Realtime publication for Phase 7. `reconcile_tallies()` rebuilds it from votes and audits any drift.
- `cast_vote(voter_key, voter_user, submission, ip_hash, net_hash, ua_hash)`: **service role only**, one transaction, returns a code instead of raising (so rejections are audited). Checks in order:
  1. entry is public;
  2. campaign is active;
  3. inside the voting window;
  4. device key is well-formed;
  5. signed-in voter isn't suspended; no self-votes; participants may vote only if the setting allows;
  6. rate limits per device per minute, per IP and per network per hour;
  7. advisory lock per voter-week;
  8. IP cap per participant per week;
  9. strategy (`per_participant_per_week`, `once_per_week`, `multiple` with daily cap);
  10. insert; a unique violation returns `duplicate`.
  On success it sets `rules_locked_at` and returns the new total if totals are public.
- `voter_state`: which entries a device or account has voted for, plus public totals.
- `invalidate_votes(ids[], reason)`: campaign admin, reason required, up to 1000 at a time, audited. `restore_vote` refuses if the voter has since cast another valid vote.
- `detect_suspicious_votes()` flags (never invalidates) `ip_burst`, `many_devices_one_network`, `participant_burst` and `repeat_fingerprint`. It runs from `run_scheduler()` every 5 minutes, which also prunes rate-limit windows.
- `campaign_vote_stats`: staff only. Valid, invalidated, flagged, unique voters, and rejections in the last 24 hours and by reason over 7 days.

**App**
- `POST /api/votes`:
  1. Zod-validates the body;
  2. **verifies Turnstile** server-side (with real keys it also requires the `vote` action and our hostname);
  3. reads or issues the **signed httpOnly `bv_device` cookie** (HMAC; tampered cookies are replaced);
  4. uses the account instead when signed in;
  5. hashes IP, /24 or /48 network and UA with `VOTE_HASH_SALT`;
  6. calls `cast_vote` with the service role.
  It returns friendly messages: 409 for rule rejections, 429 for rate limits, 403 for a failed captcha.
- `GET /api/votes/state?ids=` returns this browser's or account's votes and the public totals.
- `src/modules/voting`: `identity.ts` (pure, unit-tested), the Turnstile verifier, `VotingProvider` (one invisible Turnstile widget per page; tokens executed per vote and reset), and `VoteButton` (Vote → Voted, with the total when public). Buttons are disabled outside the voting window.
- Vote buttons are on gallery cards, in the lightbox and on entry pages.
- Admin **Votes** page (sidebar):
  - per-campaign stats cards;
  - blocked attempts by reason;
  - All / Flagged / Invalidated filters;
  - a table with hashed voter, IP and network prefixes, and flags;
  - bulk invalidation with a reason, and per-vote restore.
- Env: `TURNSTILE_SECRET_KEY`, `VOTE_HASH_SALT`, `VOTE_DEVICE_SECRET`. Local values were generated into `.env.local`; Vercel needs them too.

**Tests:** 156 passing.
- `tests/db/voting.test.ts` (18 tests):
  - tally and rules lock;
  - each strategy, the daily cap and hidden totals;
  - self-vote, participants-can't-vote and suspended voter;
  - malformed key, IP cap and rate limits;
  - flagged, disqualified and paused targets;
  - audit of accepted and rejected attempts;
  - API roles can't cast votes or write votes or tallies;
  - staff-only visibility;
  - invalidate/restore permissions, the restore conflict and zero reconcile drift;
  - network flagging and stats access.
- `tests/unit/voting-identity.test.ts` (11 tests).

**Verified end to end** on the dev server against production: a bad body gives `bad_request`; Turnstile is verified with Cloudflare; the device cookie is set httpOnly; `cast_vote` runs with the service role (`submission_not_eligible`, since no entries are approved yet); `/api/votes/state` reads the cookie back.

**To do before launch:** real Turnstile keys (the test secret accepts any token). Add the three voting secrets to Vercel. Cast a real vote once an entry is approved.

## Phase 7 · Leaderboard engine (2026-12-10)

**Database:** migration `supabase/migrations/20261210000300_leaderboards.sql`, pushed to production.
- Rankings are computed on read from the trigger-maintained `participant_week_tallies`, with eligibility applied at read time: the participant's entry for the week is **currently approved**, the participation is active, and the campaign is public. Flagging, rejecting or disqualifying therefore takes effect immediately, with no rewrite of totals.
- **Tie policy (weekly and overall alike):** `RANK() OVER (ORDER BY votes DESC)`, giving 1, 2, 2, 4; tied rows are listed by participant number.
- `compute_week_ranking` and `compute_overall_ranking` are internal; the overall ranking sums eligible weeks and includes a `weekly` breakdown.
- `week_leaderboard(week)` and `overall_leaderboard(campaign)`: public, SECURITY DEFINER, with public-safe fields only. Vote counts (and the weekly vote breakdown) are returned only if the campaign shows totals, or to the campaign's staff (`can_see_vote_totals`). Positions are always shown. `previous_rank` comes from the latest snapshot at least ~50 minutes old.
- `leaderboard_snapshots`: internal, no API access. `take_leaderboard_snapshots` covers voting and closed weeks plus overall. `run_scheduler` takes **hourly** snapshots for campaigns with voting activity, takes a final snapshot once a campaign completes, and then sends **`final_leaderboard`** to participants once. It prunes snapshots older than 30 days for active campaigns and runs `reconcile_tallies()` nightly at about 03:00 UTC.
- Columns are named `rank_position` and `previous_rank`, because `position` is a PostgreSQL keyword.

**App:** `src/modules/leaderboard`.
- Live queries (not cached) through the session client, so staff see hidden counts.
- `Podium`: top three on arched plinths, ordered 2 · 1 · 3, with shared labels for ties.
- `RankingTable`: rank, ▲/▼ movement, avatar, name, number, entry (weekly) or weekly mini-bars with weeks entered (overall), and votes when visible; the viewer's row is highlighted.
- `LiveRefresh`: Supabase Realtime on tally changes (debounced `router.refresh`) plus a 60-second fallback poll; shows a "Live" indicator.
- `LeaderboardView`: Overall and per-week tabs (dot on the week being voted on), podium, table and an explanation of the tie rule.
- Pages:
  - `/campaigns/[slug]/leaderboard` (public);
  - a **Leaderboard** tab in the admin campaign editor (staff see counts);
  - a home-page "Leading the way" podium for the running campaign;
  - portal **Performance** (overall position, movement and weekly breakdown per campaign).
- The campaign page gained a "Leaderboard" button.

**Tests:** 168 passing.
- `tests/db/leaderboards.test.ts` (8 tests):
  - 1, 2, 2, 4 ties ordered by number;
  - hidden counts, with positions kept, except for staff;
  - updates on invalidation;
  - disqualified and flagged entries dropped;
  - overall sums with the weekly breakdown;
  - isolation per campaign;
  - movement from an hour-old snapshot;
  - at most hourly snapshots;
  - snapshots not readable through the API.
- `tests/unit/leaderboard-ui.test.tsx` (4 tests): podium ties and hidden totals, table counts and highlight, accessible movement text.
- The unit test setup now has Testing Library cleanup and public test env values.

**Verified:**
- build, lint and tests pass;
- on production, anon gets empty boards for unknown campaigns and is denied the snapshots and internal ranking functions;
- the new routes respond, with protected routes redirecting, and the log is clean.

**Not yet seen with real votes:** needs approved entries and votes on production.

## Phase 8 · Media library & exports (2026-12-10)

**Database:** migration `supabase/migrations/20261210000400_media_exports.sql`, pushed to production.
- `export_status` enum.
- `media_exports`: scope check; `parts` jsonb; lease and attempts.
  - RLS: the requester or a campaign admin can read; no direct writes.
- RPCs:
  - `admin_media_library`: SECURITY INVOKER; filters for week, type, statuses and search; returns the total count and bytes;
  - `request_media_export`: campaign admins only; a week must belong to the campaign; selections of 1–5000 files; one active export per person; refuses empty exports; audited;
  - `claim_media_export` and `media_export_manifest`: **service role only**.
- Private **`exports`** bucket: ZIP only, 50 MB, **no user policies**.

**App:** `src/modules/media`.
- `lib.ts` (unit-tested): `planParts`, `zipPathFor` (unique, safe paths), `safeFilename` (strips directories), `toCsv` (quotes values and neutralises formulas).
- `server/export-runner.ts`: claim, plan, build parts within a ~200 s budget, upload, record progress; ready, failed and notify handling; self-continuation through `/api/jobs/media-export` (`JOBS_SECRET`); `cleanupExpiredExports`; `findStalledExports`.
- `server/downloads.ts`: download links issued after a permission check; resume.
- Admin **Media library** (sidebar):
  - campaign, week, type, status and search filters, with file count and total size;
  - thumbnail grid with selection;
  - preview dialog (photo or video) with "Download original" (5-minute signed URL, safe filename);
  - "Download selected (ZIP)", "Export this week" and "Export whole campaign" (admins only; moderators can view and download single files).
- **Export history:** scope, size, number of ZIPs, requested by you or another admin, progress bar (auto-refreshing), Download (staggered multi-part downloads), Resume, and expiry. Opening the page cleans up expired exports and restarts stalled ones.

**Tests:** 180 passing.
- `tests/db/media-exports.test.ts` (6 tests):
  - library filters and totals;
  - other campaigns' staff see nothing;
  - only campaign admins export;
  - campaign plan of approved media and one active export per person;
  - manifest order;
  - single-runner lease;
  - selection exports;
  - visibility and no direct writes or manifest access.
- `tests/unit/media-export.test.ts` (7 tests).

**Verified:**
- build, lint and tests pass;
- on production, anon is denied export rows and the manifest, and the bucket is private, ZIP-only, 50 MB;
- the job endpoint gives 401 without or with a wrong secret and 202 with the right one;
- pages redirect when signed out.

**Not yet run end to end with real files** (production has no media yet). Note for Vercel: set `JOBS_SECRET` and `NEXT_PUBLIC_APP_URL` to the deployed URL so continuation requests reach the app.

## Phase 9 · Notifications (2026-12-11)

**Database:** migration `supabase/migrations/20261211000100_notifications.sql`, pushed to production.
- `send_scheduled_reminders()` runs from `run_scheduler()` every 5 minutes, each reminder deduplicated per week via `scheduler_events`:
  - **`submission_deadline_soon`**: the deadline is less than 24 hours away; sent only to active participants who **haven't** submitted for that week (pending, approved or flagged entries count as submitted);
  - **`voting_closing_soon`**: voting closes within 24 hours; sent to participants whose entry that week is approved.
  It also deletes read notifications older than 180 days. Service role only.
- `set_notification_preferences(muted[])`: saves the caller's in-app on/off choice for every configurable type in one call. Account notices (`system`) are always on.

**Event coverage (§13), all in-app:**
- campaign published;
- registration opened;
- new weekly theme (week opens);
- submission received, approved and rejected;
- deadline approaching;
- voting opened;
- voting closing soon;
- campaign completed;
- final leaderboard.

Plus export ready and account notices (disqualify, reinstate, extensions). The `notification_deliveries` outbox, together with the `notification_channels` platform setting, is ready for email and SMS workers.

**App:** `src/modules/notifications`.
- `NotificationBell` in the portal, admin and public headers (signed in):
  - unread badge;
  - Supabase Realtime on the user's own inserts (RLS-scoped) for a live badge and a toast with "View";
  - dropdown of the 8 latest, with mark-as-read on click, "Mark all read", and links to "See all" and Settings.
- **Notification centre** `/portal/notifications`: All / Unread tabs; per-type icons; click to open and mark read; mark all read.
- **Settings** `/portal/notifications/preferences`: grouped switches (Campaign news / Your entries / Staff, the last for staff only), saved in one action.
- The `NotificationType` union moved to `src/types/notifications.ts`, because the DB types are now generated.

**Tests:** 187 passing.
- `tests/db/notifications.test.ts` (5 tests): the deadline reminder goes only to non-entrants, once; the voting-closing reminder goes only to approved entrants, once; reminders can't be triggered by API roles; muting works per user; anon can't set preferences.
- `tests/unit/notifications.test.ts` (2 tests): consistency between the UI type catalogue and the database CHECK list, and between settings and the SQL preferences list.

**Verified:** build, lint and tests pass; on production, the reminder function is denied to anon; the new pages respond (protected ones redirect), with a clean log.

## Phase 10 · Analytics & reports (2026-12-11)

**Database:** migration `supabase/migrations/20261211000200_analytics.sql`, pushed to production. All functions are security definer with `search_path=''`, and every one is scoped by `analytics_scope()`: super admins see every campaign, campaign admins only their own, and moderators, participants and anon get nothing.
- `dashboard_stats`, `weekly_breakdown`, `activity_series` (daily votes and entries) and `engagement_stats` feed the dashboard, for one campaign or all campaigns in scope.
- `report_participants`, `report_submissions`, `report_weekly_votes` and `report_overall` return report rows. Participant contact details are only returned to campaign admins and super admins.
- `log_report_export` writes an `audit_logs` row for every download.

**App:** `src/modules/analytics`.
- **`/admin` overview** (rewritten): scope tabs (All / My campaigns, plus one tab per campaign); KPI cards; a pending-review banner; votes and entries trend charts (last 30 days); votes by week; approved entries by week; top participants; an engagement card; account stats for super admins.
- Charts use Recharts with one series per chart, tooltips, and a "View data" table for each one. Votes are drawn in brand red and entries in olive, and the two never share a chart, because red and green can't be told apart with colour-vision deficiency.
- **`/admin/reports`**: campaign tabs and five report cards (participants, submissions, weekly votes, overall leaderboard, campaign summary), each downloadable as Excel or CSV. Moderators see a notice instead of the cards.
- **`GET /api/reports/[type]?campaign=&format=csv|xlsx`**: returns 401 when signed out, 403 when not an admin of that campaign, and 400 for an unknown report. Every export is audited. CSV comes with a UTF-8 BOM so Excel opens accents correctly. Responses are `no-store` attachments.
- **Formats:** `src/lib/xlsx.ts` is a small dependency-free XLSX writer (fflate) with a bold, frozen header row, auto column widths and safe sheet names. It replaces `exceljs`, which pulled in 8 vulnerable dependencies. `src/lib/csv.ts` (moved from the media module) keeps numbers numeric and neutralises formula injection in text cells (`=`, `+`, `-`, `@`, tab, CR).

**Tests:** 195 passing.
- `tests/db/analytics.test.ts` (6 tests): scoping to the caller's campaigns; weekly and daily breakdowns; engagement; full rows for campaign admins; nothing for moderators or other campaigns' admins; exports are audited; anon is denied.
- `tests/unit/xlsx.test.ts` (2 tests): the package structure, escaping, numeric cells and frozen header, and the CSV number and formula rules. A generated workbook was also opened with openpyxl and read back correctly.

**Verified:** typecheck, lint, build and tests pass. Signed out, `/admin` and `/admin/reports` redirect to login, the report API returns 401, and an unknown report returns 400.

## Phase 11 · Users, permissions & settings (2026-12-12)

**Database:** migration `supabase/migrations/20261212000100_users_settings.sql`, pushed to production.
- `admin_list_users` (search by name, email or BRG number; filter by role and account status; paged with a total) and `admin_get_user` (profile, super admin status, staff assignments, participation). Both are for super admins only.
- `grant_super_admin` / `revoke_super_admin` now notify the person and audit only real changes. Suspended accounts can't be promoted, and concurrent revokes are serialised so the last super admin can never be removed.
- **Staff:** the new `update_campaign_staff` changes a member's role or moderator voting permission. `assign_campaign_staff` and `remove_campaign_staff` now notify the person, and every staff change is audited (`staff.assigned` / `staff.updated` / `staff.removed`). Permissions are normalised: only `can_edit_voting`, and only for moderators.
- **Settings:** `update_platform_setting` validates each key (support email, IANA time zone, banner of at most 200 characters, where empty means hidden) and audits the before and after values. Direct `UPDATE` on `platform_settings` is revoked, so this RPC is the only write path. `notification_channels` stays deployment-managed.
- **Audit:** `list_audit_logs` is a keyset-paginated feed with names resolved on the server. Super admins see everything, including actor emails; campaign admins see only their campaigns' entries, without emails; moderators and anon see nothing. Filters cover campaign, category and person. Two new indexes support it.

**App:** `src/modules/users`.
- **`/admin/users`** (super admin): search, role and status filters, role badges, paging.
- **`/admin/users/[id]`:**
  - suspend or reinstate;
  - make or remove super admin, with a confirmation and guards for the last admin and for self-removal;
  - campaign staff roles, each linking to that campaign's Staff tab;
  - participation, linking to the participant record;
  - recent activity.
- **Campaign Staff tab:** each member's role and "Can edit voting" switch is now editable inline; each change saves immediately.
- **`/admin/settings`** (super admin): support email, default time zone and site banner; notification channels shown read-only.
- **`/admin/audit`** (super admins and campaign admins): a readable activity feed (`describeAudit`), filters, and Older/Newest paging.
- The sidebar has a new Administration group (Users, Audit log, Settings), shown according to role.
- **Settings in use:**
  - the banner appears at the top of public and portal pages;
  - the support email appears in the footer (the seeded `@example.com` placeholder is hidden);
  - new campaigns default to the configured time zone.
  Public reads are cached and refreshed on save (`updateTag`).
- **Effect of role changes:** roles are read from the database on every request, so a role change applies on the person's next page load.

**Tests:** 209 passing.
- `tests/db/users-settings.test.ts` (10 tests): directory search, filters and paging; detail; grant and revoke with notifications and the last-admin guard; refusing to promote a suspended account; the staff lifecycle with normalised permissions, audit and notifications; settings validation; settings access rules; the direct-write ban; audit scoping, filters, the cursor and email hiding.
- `tests/unit/audit.test.ts` (4 tests): audit descriptions and the filter categories.
- The foundation test now expects a direct settings update to be denied.

**Verified:**
- typecheck, lint, build and tests pass;
- on production, anon can't execute any new function and no API role can `UPDATE` `platform_settings`;
- signed out, the new admin pages redirect to login, and public pages render with a clean log.

## Phase 12 · Hardening & release (2026-12-13)

**Security review on production (Supabase advisors and catalog queries):**
- No table without RLS, no security definer function without a pinned `search_path`, and no unindexed foreign key.
- **Fixed** (migration `supabase/migrations/20261213000100_hardening.sql`, pushed):
  - `anon` and `authenticated` held `TRUNCATE` on 8 and 22 tables respectively. RLS doesn't cover TRUNCATE; the Data API can't issue it, but the grants are now revoked, including default privileges for future tables.
  - API roles could execute 3 trigger functions; that grant is revoked.
  - `anon`'s unused grant on `campaign_admins` is dropped.
- **Remaining advisor findings are by design** and are listed in DEPLOYMENT.md §1.
- **New `tests/db/security-catalog.test.ts`** (8 tests) locks this in for every future migration:
  - RLS is enabled everywhere;
  - `search_path` is pinned;
  - anon can execute only security definer functions on an explicit allowlist;
  - no trigger function is exposed to API roles;
  - anon has no write privileges, and signed-in users have none on derived or internal tables;
  - the tables anon can read are pinned;
  - the bucket privacy map is pinned.

**Headers (next.config.ts):**
- Added `worker-src 'self' blob:`. mediabunny can run its encoder in a blob worker, which the old CSP would have blocked in production.
- Added `manifest-src`, plus `upgrade-insecure-requests` and HSTS (2 years, including subdomains) in production.
- Added `Cross-Origin-Opener-Policy: same-origin` (sign-in is a redirect, not a popup) and a stricter `Permissions-Policy`.

**Accessibility (axe, WCAG 2.1 AA, light and dark):**
- Dark mode `--primary` is now `#f05a6c` with dark ink text. The old `#e0324a` failed both as a button with white text (4.44:1) and as link text on dark surfaces (3.9:1); the new colour passes both at ≥ 5.3:1. The deep brand red stays for decorative banner shapes.
- The info badge text is now `sky-800` (it was 3.5:1 on the yellow hero).
- The completed-week marker uses the success tokens (white on light olive was 2.6:1 in dark mode).
- With the wordmark visible, the logo link takes its name from the visible text (`label-content-name-mismatch`).
- Added a branded `app/not-found.tsx`. With Cache Components, a not-found response streams as HTTP 200 with `noindex`, which is the documented behaviour.

**Performance:**
- mediabunny (634 KB) loads only through a dynamic import when someone picks a video, and Recharts (433 KB) only on `/admin`.
- List thumbnails are now lazy-loaded.
- Raw `<img>` tags are kept on purpose: they show short-lived signed URLs, which the image optimiser can't cache.

**Playwright** (`playwright.config.ts`, `e2e/`, 41 checks on desktop Chrome and Pixel 7):
- These run against a production build, or against a deployment via `E2E_BASE_URL`. They are read-only against the live database.
- Covered:
  - public pages and the 404 page;
  - Google-only sign-in;
  - the theme toggle;
  - guards on every portal and admin area (with `next` preserved);
  - API refusals (reports 401, job endpoint 401 with no or wrong secret, malformed vote 400 with `no-store`);
  - the open-redirect check;
  - security headers and zero CSP violations on load;
  - axe on public and auth pages in both themes.

**Docs:**
- New `docs/DEPLOYMENT.md`: Vercel project and environment matrix, preview protection, Supabase URLs, scheduler check, Google and Turnstile setup, first-run settings, the automated and manual release checklist, launch cleanup, rollback and monitoring.
- Removed stale Edge Function references from the README, HOSTED-SETUP and the architecture and security docs, and removed the `functions:deploy` script; media checks run in the app. Added `npm run db:advisors`.

**Tests:** 217 Vitest tests (unit, DB, browser) and 41 Playwright checks pass. Typecheck, lint and build are clean.

**Still to do (needs your accounts):**
- deploy to Vercel with real Turnstile keys and the production secrets;
- point the Supabase site URL and Google origins at the live domain;
- run `E2E_BASE_URL=… npm run e2e` against it;
- work through the signed-in checklist in DEPLOYMENT.md §7.

## UI elevation & motion (2026-12-13)

This round raises the craft of the whole app and adds a motion layer, keeping the Borges brand. The rules are recorded in [`DESIGN.md`](../DESIGN.md). It follows Emil Kowalski's design-engineering practice for motion; impeccable, the taste skill and ui-ux-pro-max guided the visual pass.

**Foundations:**
- Motion tokens (strong ease-out, in-out and drawer curves).
- Per-slot overlay timing with faster exits, and drawers that travel their full width.
- Press feedback on buttons; hover movement only on fine pointers.
- Reduced motion that removes movement but keeps short fades.
- Themed selection, caret and scrollbar; balanced headings.
- Fixed a theme-toggle hydration mismatch.
- Eyebrow labels removed across 24 page headers.

**Public pages:**
- **Home:** the hero gains a live featured campaign (its theme or start countdown, real data only); steps become a numbered sequence; the theme card sets the week's theme large; status chips read on any image.
- **Campaign page:** the hero gains a registration panel, and a sticky Overview / Gallery / Leaderboard bar (with "Take part") is shared by the three campaign pages.
- **Podium:** redesigned with medal rings and ordinals.
- **Sign-in / sign-up:** a split brand layout.
- **Branded 404 page** (added in Phase 12) is unchanged.

**Moments:**
- The vote heart pops on a spring, the count rolls, and the label crossfades; the toast is replaced by a live region.
- Live leaderboard rows glide to their new positions with a one-time highlight.
- The podium rises once.
- The notification bell rings and its badge pops.
- The uploader responds to drag-over and crossfades its stages.
- Entry thumbnails morph into the entry page (React `ViewTransition`), and the entry viewer swipes on touch.
- Public routes crossfade with the header anchored.
- The portal nav highlight slides.
- A one-time brand celebration plays for submitting, joining and registering.

**Checks:**
- 217 unit, DB and browser tests and 47 Playwright checks pass (6 new motion checks).
- Axe AA passes in light and dark. Buttons on yellow use the true Borges red, because the dark theme's red failed contrast with white text.
- `motion` loads only on the gallery, leaderboard, entry and portal nav.

**Not yet seen with real content:** signed-in screens (portal, admin) and pages with entries and votes. Production has no entries yet.
