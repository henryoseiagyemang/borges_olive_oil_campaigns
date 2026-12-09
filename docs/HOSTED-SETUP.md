# Hosted Supabase Setup (no Docker)

Development runs against a **hosted Supabase project** instead of a local Docker stack. Migrations, auth settings, Edge Functions and generated types are all managed from this repo with the Supabase CLI (installed as a dev dependency, so use `npx supabase …`). The fast database tests (`npm run test:db`) still run locally on PGlite, so they never touch the hosted project.

> **One project = production.** The linked project's default (main) database is the live database. There is no separate dev project and no Supabase Branching. Local development (`npm run dev`) and the live Vercel site both talk to it, so follow the rules below.

### Working safely against the production database
1. **Test migrations before pushing.** `npm run test:db` applies every migration to a throwaway local Postgres (PGlite) and runs the RLS and RPC tests. Only `npm run db:push` once that passes.
2. **Migrations are forward-only and additive where possible.** Never edit a pushed migration. Prefer adding columns or tables over dropping them, and split destructive changes (rename/drop) into a later migration once the code no longer uses the old shape.
3. **Check before you push.** Run `npm run db:status` to see what will be applied. Back up first (Dashboard → Database → Backups) before any risky migration.
4. **Never** run `supabase db reset --linked`, `--include-seed`, or `supabase/seed.sql` against this project.
5. **Test data is real data.** Accounts, campaigns and votes created while developing live in production. Use clearly named test accounts (e.g. `you+test1@yourdomain.com`) and draft campaigns, and remove them before launch.
6. **Keep the secret key out of the browser and out of git.** It is the production service key.
7. **Config pushes affect the live site.** `npm run config:push` changes production auth settings. Keep `SUPABASE_AUTH_SITE_URL` set to the **live** URL once the site is deployed. Localhost is allowed through the redirect list, so local Google sign-in keeps working.

If you later want an isolated sandbox, add a second (free) project or enable Branching; the migrations work unchanged.

## 1. Create the project
1. At supabase.com → **New project**: pick an organisation, name it (e.g. `borges-campaigns`) and choose the region closest to your users. This is the production project.
2. Save the **database password** in a password manager. `link` and `db push` ask for it.
3. Note the **project ref**, the `xxxxxxxxxxxxxxxxxxxx` part of `https://supabase.com/dashboard/project/<ref>`.

## 2. Link the repo (run in your own terminal)
```bash
npx supabase login                         # opens a browser once
npm run db:link -- --project-ref <ref>     # prompts for the database password
```
This writes `supabase/.temp/` (git-ignored). To work non-interactively (CI), set `SUPABASE_ACCESS_TOKEN` and `SUPABASE_DB_PASSWORD` instead.

## 3. Push the schema
```bash
npm run db:status   # which migrations are applied remotely
npm run db:push     # applies supabase/migrations/* in order
```
- Migrations only move **forward**. Fix a mistake with a new migration and never edit one that has already been pushed.
- **Never run** `supabase db reset --linked` against a project with real data: it wipes the database.
- `supabase/seed.sql` is **not** applied by `db push`. Don't pass `--include-seed`.

## 4. Set up Google sign-in
Participants and staff sign in **only with Google**. Email-and-password sign-in is switched off, so the platform needs **no SMTP email provider**. Voters don't sign in at all.

### 4a. Create the Google OAuth client (Google Cloud Console)
1. Go to console.cloud.google.com and create a project (e.g. "Borges Campaigns"), or pick an existing one.
2. **APIs & Services → OAuth consent screen** (also called "Google Auth Platform → Branding"):
   - User type: **External**.
   - App name: `Borges Campaigns`; user support email: yours; optionally upload the logo.
   - Authorised domains: add **`supabase.co`**, plus your own domain later.
   - Developer contact email: yours.
   - Scopes: the defaults (`openid`, `email`, `profile`) are all the app needs.
   - **Publishing status:** while in *Testing*, only test users you add can sign in. Click **Publish app** before launch. Basic scopes don't need Google verification, though Google may still review the app name and logo.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   - Application type: **Web application**.
   - **Authorised JavaScript origins:** `http://localhost:3000` and later your live URL (e.g. `https://borges-campaigns.vercel.app`).
   - **Authorised redirect URIs:** **`https://<project-ref>.supabase.co/auth/v1/callback`**. For this project that's `https://mhlhdpfnkefklqvlsbav.supabase.co/auth/v1/callback`.
4. Copy the **Client ID** and **Client secret**.

### 4b. Give the credentials to Supabase
Choose **one** of:
- **From the repo (recommended):** put them in the git-ignored `supabase/.env`:
  ```
  SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID=…apps.googleusercontent.com
  SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET=…
  ```
  then preview and apply all auth settings from `supabase/config.jsonc`:
  ```bash
  npm run config:diff
  npm run config:push   # shows the diff and asks before writing
  ```
- **By hand:** Dashboard → **Authentication → Sign In / Providers → Google**: enable it, paste the Client ID and secret, save. Then apply the other settings in the table below.

### 4c. Auth settings this project expects
| Setting | Value |
|---|---|
| Providers → **Google** | **enabled** with your client ID and secret |
| Providers → **Email** | **disabled** (no password sign-up, no emails to send) |
| Attack Protection → CAPTCHA | **off**. It only applies to password and OTP sign-in; Turnstile protects votes instead |
| URL Configuration → Site URL | `http://localhost:3000` now, the live URL once deployed (`SUPABASE_AUTH_SITE_URL`) |
| URL Configuration → Redirect URLs | `http://localhost:3000/**` and your live URL `/**` (`SUPABASE_AUTH_REDIRECT_URL`) |

> If Google sign-in fails with `redirect_uri_mismatch`, the Supabase callback URL in step 4a.3 is missing or mistyped. If you land back on `/login?error=oauth_failed`, check the Redirect URLs list in Supabase.

## 5. Configure the app
1. Copy keys from **Dashboard → Project Settings → API Keys** into `.env.local`:
   - `NEXT_PUBLIC_SUPABASE_URL` = `https://<ref>.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = the publishable key (`sb_publishable_…`) or the legacy anon key
   - `SUPABASE_SERVICE_ROLE_KEY` = the secret key (`sb_secret_…`) or the legacy service_role key. **It bypasses RLS: never commit it, and never prefix it with `NEXT_PUBLIC_`.**
2. Turnstile (used for votes from Phase 6): the test site key `1x00000000000000000000AA` always passes. For real keys, create a widget in the Cloudflare dashboard → Turnstile and add `localhost` and your domain.
3. Generate types from the hosted schema (replaces the hand-written file):
   ```bash
   npm run db:types
   ```
4. Run `npm run dev`.

## 6. Create the first super administrator
1. Open the app, click **Sign up with Google** on `/register`, and pick your Google account.
2. In **Dashboard → SQL Editor**, run [`supabase/snippets/bootstrap-super-admin.sql`](../supabase/snippets/bootstrap-super-admin.sql) with your email.
3. Sign out and back in. **Admin dashboard** now appears in the account menu.

## 7. Connect the Supabase MCP (optional, recommended)
Connect the Supabase MCP server to Claude Code with access to this project. That lets Claude inspect the live schema, run Supabase's **security and performance advisors**, and check RLS directly. Prefer a read-only or development-scoped connection.

## 8. Edge Functions and voting secrets (from Phase 4 onwards)
```bash
npm run functions:deploy        # deploys via the API, no Docker needed (finalize-media)
```
Voting (Phase 6) runs in the Next.js app, so its secrets live in `.env.local` / Vercel, not in Supabase: `TURNSTILE_SECRET_KEY`, `VOTE_HASH_SALT`, `VOTE_DEVICE_SECRET` (each `openssl rand -hex 32`, except the Turnstile key).

## 9. Verification checklist
- [ ] `npm run db:status` shows every local migration applied remotely.
- [ ] **Sign up with Google** lands on `/portal` signed in, and the profile shows your Google name.
- [ ] Cancelling on Google's screen returns to `/login` with "Google sign-in was cancelled".
- [ ] Signing out and back in with Google reuses the same account (no duplicate profile).
- [ ] After bootstrapping, `/admin` shows the user KPIs. A non-admin is redirected to `/portal`.
- [ ] Dashboard → Advisors → Security shows no RLS or `search_path` warnings for the `public` schema.

## Environment summary
| Where | Values |
|---|---|
| `.env.local` (Next.js, git-ignored) | URL, publishable key, secret key, Turnstile site key, app URL, `JOBS_SECRET`, `TURNSTILE_SECRET_KEY`, `VOTE_HASH_SALT`, `VOTE_DEVICE_SECRET` |
| `supabase/.env` (CLI, git-ignored) | site URL, redirect URL, Google client ID and secret, used by `config push` |
| Vercel / `.env.local` (Phase 6) | `TURNSTILE_SECRET_KEY`, `VOTE_HASH_SALT`, `VOTE_DEVICE_SECRET` |
| Vercel project env (Production) | same keys as `.env.local` (same project), with `NEXT_PUBLIC_APP_URL` = live URL and a fresh `JOBS_SECRET` |
