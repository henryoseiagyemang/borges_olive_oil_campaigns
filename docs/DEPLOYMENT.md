# Deployment & Release

How to put Borges Campaigns live on **Vercel**, wired to the hosted **Supabase** project, and how to check a release. First-time Supabase setup (linking, Google OAuth client, first super admin) is in [HOSTED-SETUP.md](HOSTED-SETUP.md). This guide assumes that is done.

```
Browser ──▶ Vercel (Next.js 16) ──▶ Supabase project (Postgres + Auth + Storage + Realtime + pg_cron)
              │                         ▲
              ├─ Cloudflare Turnstile   └─ Google OAuth (sign-in for participants and staff)
              └─ /api/jobs/media-export re-invokes itself with JOBS_SECRET while building ZIPs
```

> **There is one database.** Local development, Vercel Preview and Vercel Production all use the same Supabase project. Anything done on a preview deployment changes live data. Protect previews (step 2.4) and use clearly named test accounts.

## 1. Pre-flight (on your machine)
```bash
npm run check          # typecheck + lint + unit/DB/browser tests
npm run e2e            # production build + Playwright: public pages, guards, headers, accessibility
npm run db:status      # every local migration must show as applied remotely
npm run db:advisors    # Supabase security/performance advisors (read-only)
```
Expected advisor output (reviewed in Phase 12; anything else needs a look):
- `authenticated_security_definer_function_executable`: the app's RPCs. Each one checks the caller's role itself.
- `anon_security_definer_function_executable`: the public read functions (gallery, entries, profiles, leaderboards) and the storage-policy helpers, which match the allowlist in `tests/db/security-catalog.test.ts`. `rls_auto_enable` is created by the Supabase platform, not by this repo.
- `multiple_permissive_policies`: public and staff read policies on the same tables; accepted at this scale.
- `auth_leaked_password_protection`: not applicable, because password sign-in is disabled.

## 2. Vercel project
1. **Import** the GitHub repository in Vercel (Add New → Project). The framework preset is **Next.js**, and the build command and output stay at their defaults.
2. **Node.js version**: 24.x or 26.x (Project Settings → Build and Deployment). `package.json` requires ≥ 22.
3. **Environment variables** (Project Settings → Environment Variables):

   | Variable | Production | Preview | Notes |
   |---|---|---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | ✅ | ✅ | `https://mhlhdpfnkefklqvlsbav.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✅ | ✅ | Publishable key (`sb_publishable_…`) |
   | `NEXT_PUBLIC_APP_URL` | live URL | preview URL or leave unset | Used for links and for export jobs to call back into the app |
   | `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | **real** site key | real or test key | Test key `1x00000000000000000000AA` always passes. Never use it in Production |
   | `SUPABASE_SERVICE_ROLE_KEY` | ✅ | ✅ | Secret key (`sb_secret_…`). **Sensitive**. Never `NEXT_PUBLIC_` |
   | `TURNSTILE_SECRET_KEY` | **real** secret | matching key | Must pair with the site key |
   | `JOBS_SECRET` | fresh | fresh | `openssl rand -hex 32`. Protects `/api/jobs/media-export` |
   | `VOTE_HASH_SALT` | fresh | ✅ | `openssl rand -hex 32`. **Don't change after launch**: changing it resets voter identities, so people could vote again |
   | `VOTE_DEVICE_SECRET` | fresh | ✅ | `openssl rand -hex 32`. Signs the voter device cookie. Changing it re-issues every device cookie (same effect) |

   The app validates these at runtime with Zod (`src/lib/env.ts`, `src/lib/env.server.ts`), so a missing or malformed value fails loudly.
4. **Protect previews**: Project Settings → Deployment Protection → Vercel Authentication for Preview deployments. Previews share the production database.
5. **Function duration**: `/api/jobs/media-export` sets `maxDuration = 300`, which is within the default limit, so no change is needed.

## 3. Supabase settings for the live URL
1. In `supabase/.env` (git-ignored) set:
   ```
   SUPABASE_AUTH_SITE_URL=https://<live-domain>
   SUPABASE_AUTH_REDIRECT_URL=https://<live-domain>/**
   ```
   Then run `npm run config:diff` and `npm run config:push`. `http://localhost:3000/**` stays in the redirect list for local development.
   For Google sign-in on preview deployments, add their pattern too (Dashboard → Authentication → URL Configuration), e.g. `https://*-<team>.vercel.app/**`.
2. **Scheduler**: the migrations created the pg_cron job `borges-run-scheduler` (`*/5 * * * *`). Check it's active and succeeding:
   ```sql
   select j.jobname, j.schedule, j.active, d.status, d.start_time
     from cron.job j left join lateral (
       select status, start_time from cron.job_run_details where jobid = j.jobid order by start_time desc limit 1) d on true;
   ```
   Verified active and succeeding during Phase 12. It moves campaigns and weeks through their schedule, sends reminders and takes leaderboard snapshots.
3. **Storage**: buckets and their policies come from the migrations. Entries (`submissions`) and `exports` are private. `avatars` and `campaign-assets` are public by design. The Free plan caps uploads at 50 MB per file, which is why videos are compressed in the browser to ≤ 45 MB.

## 4. Google and Cloudflare
- **Google OAuth client** (Google Cloud Console → Credentials): add the live origin `https://<live-domain>` under *Authorised JavaScript origins*. The redirect URI remains the Supabase callback `https://mhlhdpfnkefklqvlsbav.supabase.co/auth/v1/callback`. On the consent screen, click **Publish app**: while it's in *Testing*, only listed test users can sign in.
- **Cloudflare Turnstile**: create a widget (Managed mode) with the live hostname (and `localhost` if you use real keys locally), then put its site key and secret key into Vercel.

## 5. Deploy
Pushing to `main` deploys Production; other branches get Preview deployments. Or deploy from the CLI:
```bash
npm i -g vercel
vercel link
vercel env pull .env.vercel.local   # optional: inspect what Vercel has
vercel --prod
```

## 6. First-run configuration (in the app)
1. Sign in with Google on the live site. If you aren't a super admin yet, run `supabase/snippets/bootstrap-super-admin.sql` (see HOSTED-SETUP §6).
2. **Admin → Settings**: set a real **support email** (the seeded `support@example.com` is hidden until replaced) and the **default time zone** (e.g. `Africa/Accra`).
3. **Admin → Users**: make a second super admin, so a lost account doesn't lock you out. Assign campaign staff from each campaign's **Staff** tab.

## 7. Verify the release
**Automated, against the deployment:**
```bash
E2E_BASE_URL=https://<live-domain> npm run e2e   # also asserts HSTS over HTTPS
```
**Manual, signed-in** (the parts automation can't do without a Google account):
- [ ] Google sign-in lands on `/portal`. Cancelling returns to `/login` with a message.
- [ ] Become a participant, join a published campaign and accept the terms.
- [ ] Upload an image and a video (a phone video over 50 MB compresses and uploads with progress). A renamed non-image file is rejected.
- [ ] As a moderator, approve one entry and reject one with a reason. The participant sees both and gets notifications.
- [ ] Vote from a phone with the real Turnstile widget (no sign-in). A second vote for the same entry is refused, and the leaderboard updates live.
- [ ] As a campaign admin, invalidate a vote with a reason. Totals drop, and it shows in the vote audit.
- [ ] Media library: download one file, request a ZIP export for a week, and download it when ready.
- [ ] Reports: the participants report opens in Excel (accents intact). The audit log shows "Downloaded the … report".
- [ ] Admin → Users: grant and revoke super admin on a test account. Their access changes on their next page load.
- [ ] Settings → site banner appears on public pages. Clearing it hides it.
- [ ] Light and dark mode on a phone, a tablet and a desktop.
- [ ] `npm run db:advisors` shows only the expected findings (§1).

## 8. Launch cleanup
- Remove test accounts, draft campaigns and test votes created during development, because they're in the production database. Prefer the app (withdraw, invalidate, delete campaign) over raw SQL. Back up first (Dashboard → Database → Backups).
- Replace the placeholder logo JPG with an SVG or transparent PNG when Borges supplies one (`public/brand/`).
- Check the Supabase plan: Free projects have storage and egress limits and can be paused after inactivity. Move to Pro before a public campaign.

## 9. Rollback & changes after launch
- **App**: Vercel → Deployments → promote the previous deployment (instant rollback).
- **Database**: migrations are forward-only. Fix a bad migration with a new one, tested with `npm run test:db`, checked with `npm run db:push -- --dry-run`, then pushed. Never edit a pushed migration or run `db reset --linked`.
- **Secrets**: rotating `JOBS_SECRET` or the Supabase secret key is safe at any time (redeploy after). See the notes on `VOTE_HASH_SALT` and `VOTE_DEVICE_SECRET` above.

## 10. Monitoring
- **Vercel**: Logs and Observability for route handler errors (`/api/votes`, `/api/reports/*`, `/api/jobs/media-export`).
- **Supabase**: Logs (Postgres, Auth, Storage), Reports, and `cron.job_run_details` for the scheduler.
- **App**: Admin → Audit log (who changed what), Votes (suspicious activity), and the Media library export history.
