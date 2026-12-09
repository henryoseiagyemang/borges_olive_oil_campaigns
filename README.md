# Borges Campaigns

Campaign participation, media submission and voting platform for Borges.
Built with Next.js 16, Tailwind v4, shadcn/ui and Supabase (Postgres, Auth, Storage, Realtime). Deployed on Vercel: see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

- Design docs: [`docs/`](docs/) (start with [01 FRD](docs/01-functional-requirements.md) and [05 Architecture](docs/05-architecture.md))
- Progress: [`docs/PROGRESS.md`](docs/PROGRESS.md)

## Prerequisites
- Node.js 22+ (24 recommended)
- The hosted Supabase project, which is **the production database**: read the safety rules in **[docs/HOSTED-SETUP.md](docs/HOSTED-SETUP.md)** before pushing anything. No Docker is required.

## Getting started
```bash
npm install
npx supabase login
npm run db:link -- --project-ref <your-project-ref>
npm run db:push            # apply supabase/migrations to the hosted project
npm run config:push        # apply auth settings (Google sign-in) from supabase/config.jsonc + supabase/.env
cp .env.example .env.local # then paste the project URL and keys
npm run db:types           # regenerate src/types/database.ts from the hosted schema
npm run dev                # http://localhost:3000
```
Sign-in uses **Google only**; create the OAuth client first (setup guide §4). Then sign up with Google in the app and run
[`supabase/snippets/bootstrap-super-admin.sql`](supabase/snippets/bootstrap-super-admin.sql) in the SQL Editor
to become the first super administrator.

No SMTP email provider is needed: participants and staff use Google sign-in, and voters don't sign in.

`supabase/seed.sql` is for a local Docker stack only and is never applied to the hosted project.

## Scripts
| Script | Purpose |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run typecheck` | Route type generation + `tsc` |
| `npm run lint` | ESLint (includes the service-role import guard) |
| `npm test` | Unit, database (PGlite) and browser (headless Chromium) tests. First run: `npx playwright install chromium` |
| `npm run test:db` | Applies every migration to in-process Postgres (PGlite) and runs RLS/RPC tests. No Docker needed |
| `npm run e2e` | Playwright end-to-end tests against a production build (signed-out flows, guards, headers, axe accessibility); `E2E_BASE_URL=https://… npm run e2e` checks a deployment |
| `npm run db:link` / `db:status` / `db:push` | Link the hosted project, list remote migrations, apply new migrations |
| `npm run db:types` | Generate TypeScript types from the linked project |
| `npm run config:diff` / `config:push` | Preview/apply auth settings from `supabase/config.jsonc` |
| `npm run check` | typecheck + lint + tests |
| `npm run db:advisors` | Supabase security/performance advisors on the hosted project (read-only) |
