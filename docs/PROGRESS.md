# Project Progress

Status legend: ✅ done · 🟡 in progress · ⬜ not started · ⚠️ blocked/needs input

| Phase | Status | Notes |
|---|---|---|
| 0 · Docs & scaffold | ✅ | 2026-12-08 |
| 1 · Foundation: auth & users core | ✅ | 2026-12-08. Migration live on the production project |
| 2 · Campaigns & weeks | ⬜ | next |
| 3 · Participants | ⬜ | |
| 4 · Submissions & moderation | ⬜ | |
| 5 · Gallery & profiles | ⬜ | |
| 6 · Voting engine | ⬜ | |
| 7 · Leaderboard engine | ⬜ | |
| 8 · Media library & exports | ⬜ | |
| 9 · Notifications UI | ⬜ | |
| 10 · Analytics & reports | ⬜ | |
| 11 · Users & settings | ⬜ | |
| 12 · Hardening & release | ⬜ | |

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
