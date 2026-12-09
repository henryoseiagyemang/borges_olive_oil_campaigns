# 04 · Screens & Navigation

Route groups in `src/app`. Guards run server-side in layouts (`requireUser`, `requireStaff`, `requireSuperAdmin`), and `proxy.ts` refreshes the session.

## Public site (`(public)` group)
Top nav: Borges logo · Campaigns · Leaderboards · (Sign in | Avatar menu). On mobile the nav collapses into a sheet.

| Route | Screen | Key elements |
|---|---|---|
| `/` | Home | Yellow arched hero for the featured active campaign; **current week theme card** (countdown to deadline / voting close); "This week's entries" strip; top-3 podium; upcoming and completed campaign rails; join CTA |
| `/campaigns` | Campaign index | Filter by status (Active / Upcoming / Completed); campaign cards with banner, dates, week progress |
| `/campaigns/[slug]` | Campaign detail | Banner, topic, objective, timeline of weeks (completed ✓ / current ● / upcoming ○), rules and terms, Join button (state-aware), links to gallery and leaderboard |
| `/campaigns/[slug]/gallery` | Gallery | Filters: week/theme, media type; search participant; masonry-like grid; infinite scroll; skeletons; empty state |
| `/campaigns/[slug]/gallery/s/[id]` (intercepted) and `/s/[id]` | Submission detail | Modal over the gallery when navigated, full page on direct load; media carousel (image zoom, video player), title, caption, participant chip, Vote button, vote total (if public), share link |
| `/campaigns/[slug]/leaderboard` | Leaderboard | Tabs: **Weekly** (week switcher, movement ▲▼) / **Overall** (podium for top 3, table with weekly breakdown sparkline) |
| `/p/[participantNumber]` | Participant profile | Avatar, name, number, bio, campaigns, approved entries grid, weekly performance chart |

## Auth (`(auth)` group)
`/login` (Continue with Google) · `/register` (Sign up with Google, participant benefits) · `/auth/confirm` (OAuth callback). Both pages use the centred card layout on a yellow brand field with the logo. No password pages exist.

## Participant portal (`/portal`)
Layout: top bar plus a left rail (bottom tab bar on mobile).

| Route | Screen |
|---|---|
| `/portal` | Dashboard: my campaigns, this week's task per campaign (Submit / Submitted / Approved), deadlines, latest notifications |
| `/portal/become-participant` | Participant profile completion (phone, bio, avatar) → assigns participant number |
| `/portal/campaigns` | Available and joined campaigns; join with a terms acceptance dialog |
| `/portal/submit` | **Submission wizard:** 1 campaign → 2 week → 3 instructions → 4 upload (drag/drop, per-file progress, retry) → 5 title and caption → 6 preview → submit |
| `/portal/submissions` | My submissions: status badges, moderation feedback, edit/resubmit, withdraw |
| `/portal/performance` | My votes and rankings per week and overall (charts) |
| `/portal/notifications` | Notification centre |
| `/portal/profile` | Profile and password |

## Admin dashboard (`/admin`)
Layout: collapsible sidebar plus a top bar (global search ⌘K, notification bell, theme toggle, profile menu). The campaign switcher sits in the sidebar header.

Sidebar:
- Overview
- Campaigns
- Moderation (badge with pending count)
- Participants
- Media Library
- Votes
- Reports
- **Super admin only:** Users & Roles, Settings

| Route | Screen |
|---|---|
| `/admin` | Overview: KPI cards, votes-by-week chart, submissions over time, top performers, pending moderation |
| `/admin/campaigns` | Data table (status, dates, participants, submissions, votes); New campaign |
| `/admin/campaigns/new` | Create wizard: details → schedule & weeks → settings & voting rules → review |
| `/admin/campaigns/[id]` | Tabs (built so far: Overview · Weeks & themes · Participants · Settings · Staff): **Overview** · **Weeks** (list, edit drawer, reorder, preview, publish/open/close) · **Settings** (voting rules, limits) · **Participants** · **Submissions** · **Votes** · **Leaderboard** · **Staff** (super admin) · **Reports** |
| `/admin/moderation` | Queue across assigned campaigns: filter, keyboard shortcuts (A approve, R reject, F flag, J/K next/prev), reject-with-reason dialog |
| `/admin/participants` | Search and filter by campaign/status; detail drawer with history, submissions, votes received; suspend/disqualify |
| `/admin/media` | Media library: filters, grid/list toggle, preview/play, multi-select, download, "Export week" / "Export campaign", export history tab |
| `/admin/votes` | Vote audit table, suspicious flag filter, invalidate/restore with reason |
| `/admin/reports` | Report cards (participants, submissions, weekly votes, overall leaderboard, campaign summary) × CSV / XLSX |
| `/admin/users` | Users table (search, role/status filters); `/admin/users/[id]`: roles, staff assignments, participation, suspend/reinstate, grant/remove super admin, recent activity (super admin) |
| `/admin/settings` | Platform settings: support email, default time zone, site banner (super admin) |
| `/admin/audit` | Audit log feed with campaign/category/person filters (super admin: all; campaign admin: own campaigns) |

## Shared UX states
- **Loading:** route-level `loading.tsx` skeletons matching the final layout.
- **Empty:** illustrated `EmptyState` with a next action (e.g. "No entries yet: be the first to submit").
- **Errors:** `error.tsx` boundaries with retry; form errors inline; toast for async results.
- **Destructive actions** (reject, disqualify, invalidate, delete) use `ConfirmDialog` with a required reason where the spec demands one.
