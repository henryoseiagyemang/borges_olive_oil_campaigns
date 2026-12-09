# 06 · Implementation Roadmap

Every phase delivers:
- migrations and RLS;
- backend services and functions;
- UI;
- Zod validation;
- tests (pgTAP + Vitest, plus Playwright when a journey is complete);
- verification;
- an entry in [PROGRESS.md](PROGRESS.md).

A phase is **done** only when nothing in it uses mock data or has dead buttons.

| # | Phase | Scope | Exit criteria |
|---|---|---|---|
| 0 | Docs & scaffold | Docs 01–07; Next.js 16 + TS + Tailwind v4 + shadcn; Borges tokens, fonts, logo; Supabase init/config; env validation; Supabase clients; Vitest/Playwright/Prettier config | `npm run typecheck && npm run lint && npm run build` pass |
| 1 | Foundation: auth & users core | Enums, profiles + trigger, user_roles, campaign_admins, authz helpers, audit_logs, notifications core (`emit_notification`), platform_settings; register/login/verify/reset with Turnstile; proxy session refresh; public/portal/admin shells with role guards; theme toggle | A new user can register, verify and sign in; a seeded super admin reaches `/admin`; a non-staff user is redirected; pgTAP RLS tests pass |
| 2 | Campaigns & weeks | campaigns, campaign_settings, campaign_weeks, `create_campaign_with_weeks`, reorder, status machine, `run_scheduler` + pg_cron; admin campaign list/wizard/detail/weeks; public campaign pages; current theme on home | An admin creates a 4-week campaign and edits week 2 alone; the scheduler moves statuses; the home page shows the current theme |
| 3 | Participants | participants (+ number sequence), campaign_participants, `join_campaign`; portal dashboard, become-participant, join with terms, profile/avatar upload; admin participant table, filters, history, suspend/disqualify | Join is rejected outside the registration window; disqualification is visible; staff of campaign A cannot see B's participants |
| 4 | Submissions & moderation | Browser video compression (WebCodecs, ≤ 45 MB, per-week max video length, default 90 s), buckets + storage RLS, submissions, submission_media, exceptions, moderation_logs, `transition_submission`, `finalize-media`; TUS upload with progress; submission wizard; moderation queue | An image and a video upload with progress; an invalid file is rejected; outside the window is blocked unless an exception exists; approve/reject with reason is visible to the participant |
| 5 | Gallery & profiles | `v_public_submissions`, signed URL helper, gallery filters + infinite scroll, intercepted modal, video player, participant profiles | Only approved entries are shown; no raw storage paths reach the client |
| 6 | Voting engine | votes, vote_audit_logs, rate_limit_hits, `cast_vote`, `/api/votes` route (Turnstile + signed device cookie + IP caps), rules editor, vote button, invalidate/restore, `detect_suspicious_votes`, admin votes screen | The pgTAP rule matrix passes, including the concurrency test; a second vote from the same device is rejected; IP caps hold; self-votes by signed-in participants are rejected |
| 7 | Leaderboard engine | tallies + trigger + reconcile, leaderboard views, snapshots, weekly/overall pages, podium, Realtime refresh | Totals change on vote and on invalidation; ties are ranked 1, 2, 2, 4 in both boards |
| 8 | Media library & exports | admin library, single downloads, media_exports, request RPC, pg_net trigger, streaming ZIP job, export history, expiry | A week export downloads as a ZIP with the folder structure |
| 9 | Notifications | bell (Realtime), notification centre, mark read, preferences, wiring of all events, outbox | Each listed event produces a notification |
| 10 | Analytics & reports | stats SQL functions, admin overview charts, campaign reports, CSV/XLSX exports | KPIs match the database counts; files open in Excel |
| 11 | Users & settings | users admin, role grants, staff assignment UI, moderator permissions, platform settings, audit log viewer | Role changes take effect immediately |
| 12 | Hardening & release | full RLS matrix, Playwright suite, CSP/security headers, performance pass, accessibility pass, DEPLOYMENT.md | All suites green; deployed preview verified |

## Dependencies & sequencing
Phases 1 → 2 → 3 → 4 are strictly sequential. 5 needs 4. 6 needs 4. 7 needs 6. 8 needs 4. 9 hooks into 2–8 (the core emitter exists from Phase 1). 10 and 11 can follow 7.

## External prerequisites (owner: product team)
- **One hosted Supabase project, used as production** (no Docker and no branching; see [HOSTED-SETUP.md](HOSTED-SETUP.md)), plus the Supabase MCP connection.
- **Google OAuth client** (done) instead of SMTP; auth emails aren't used.
- ~~Supabase Pro plan~~: not needed. Videos are compressed in the browser to fit the Free plan's 50 MiB limit, with a 90-second default max length per week.
- **Cloudflare Turnstile** site key and secret (local development uses Cloudflare's test keys).
- **Vercel project** plus domain.
- A **high-resolution or SVG Borges logo** (the supplied file is 150×150 px).
