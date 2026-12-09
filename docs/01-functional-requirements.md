# 01 · Functional Requirements Document

**Product:** Borges Campaigns, a platform for campaign participation, media submission and voting
**Status:** Approved baseline (v1.0), 2026-12-08
**Related:** [02 Database](02-database.md) · [03 Permissions](03-permissions.md) · [04 Screens](04-screens-navigation.md) · [05 Architecture](05-architecture.md) · [06 Roadmap](06-roadmap.md) · [07 Security](07-security.md)

---

## 1. Purpose and scope

Borges runs creative campaigns that last a set number of weeks. Each campaign has a topic and an objective, and each week has its own theme.

- **Participants** register, join campaigns and submit photos or videos for each week's theme.
- **The public** browses approved entries and votes.
- **The platform** calculates weekly and overall rankings automatically.
- **Staff** moderate entries, manage campaigns, download media and produce reports.

Several campaigns can run at the same time and are fully isolated from one another.

### Out of scope for v1 (designed for, not built)
Email/SMS delivery (the outbox table exists), social sharing, sponsorships, prizes, certificates, multi-brand white-labelling, paid voting.

## 2. Actors

| Actor | Description |
|---|---|
| Super Administrator | Platform owner. Has full access, assigns staff and configures global settings. |
| Campaign Administrator | Runs the campaigns they are assigned to. |
| Moderator | Reviews submissions for the campaigns they are assigned to. |
| Participant | A registered user with a participant record who has joined one or more campaigns. |
| Public Voter | Any visitor. **Voting needs no account**: voters are told apart by their device (see VOT-1). Signed-in users can vote too. A voter does **not** become a participant. |
| Visitor | An anonymous person who browses published content. |
| System | The scheduler, background jobs and triggers. |

## 3. Functional requirements

IDs are stable and referenced by tests and by `PROGRESS.md`. **M** = must, **S** = should.

### 3.1 Authentication and accounts (AUTH)
| ID | Requirement | Pri |
|---|---|---|
| AUTH-1 | Participants and staff sign up and sign in **with Google** (OAuth). Email-and-password sign-in is disabled, so no SMTP provider is needed. | M |
| AUTH-2 | Email ownership is guaranteed by Google, so there's no separate verification step. Accounts are for participants and staff; voters don't need one. | M |
| AUTH-3 | Users can sign in and sign out. There are no passwords to reset; account recovery is handled by Google. | M |
| AUTH-4 | A profile is created automatically on first Google sign-in, with the name from Google. The user can edit name, phone and bio. | M |
| AUTH-5 | A suspended account cannot vote, submit or join campaigns. Its sessions are revoked. | M |
| AUTH-6 | Roles are read from the database on every privileged request. They are never trusted from the client. | M |

### 3.2 Campaign management (CMP)
| ID | Requirement | Pri |
|---|---|---|
| CMP-1 | A super admin creates a campaign with these fields: title, unique slug, description, topic, banner, thumbnail, start and end dates, duration in weeks, registration open and close dates, terms and conditions, and assigned campaign administrator. | M |
| CMP-2 | Specifying N weeks generates N week records in the same transaction. Their default dates split the campaign window into consecutive 7-day blocks. | M |
| CMP-3 | Statuses are Draft, Published, Upcoming, Active, Paused, Completed, Archived and Cancelled. Only the transitions defined in §5 are allowed. | M |
| CMP-4 | Admins can publish, pause, resume, cancel and archive a campaign. Only a super admin can delete it, and deletion is soft. | M |
| CMP-5 | The scheduler applies time-driven transitions automatically: Published→Upcoming once registration opens; Upcoming→Active when the start date passes; Active→Completed after the end date. | M |
| CMP-6 | Each campaign has its own settings: voting rules, visibility of vote totals, anti-abuse limits, default media limits. | M |
| CMP-7 | Several campaigns can be Active at once. All data is scoped by campaign. | M |

### 3.3 Weekly themes (WK)
| ID | Requirement | Pri |
|---|---|---|
| WK-1 | Each week has these fields: number, theme title, description, instructions, image, week start and end, submission open and deadline, voting open and close, allowed media types, maximum images and videos per participant, maximum file size, and status. | M |
| WK-2 | Admins can edit an individual week without affecting the others. | M |
| WK-3 | Admins can reorder weeks. Week numbers stay unique and contiguous. | M |
| WK-4 | Admins can preview a week as the public would see it before publishing it. | M |
| WK-5 | Admins can publish a theme, close submissions early, and open or close voting manually. Manual actions override the schedule. | M |
| WK-6 | The public homepage shows the current week's theme automatically for each active campaign. Upcoming and completed weeks are clearly marked. | M |
| WK-7 | Submissions outside the submission window are rejected unless an admin has granted that participant an exception for that week. | M |
| WK-8 | Date windows are validated: submission opens ≤ deadline; voting opens ≥ submission opens; voting opens ≤ voting closes. | M |

### 3.4 Participants (PRT)
| ID | Requirement | Pri |
|---|---|---|
| PRT-1 | A user becomes a participant by completing the participant profile. They receive a unique participant number (e.g. `BRG-000123`). | M |
| PRT-2 | A participant joins a campaign while its registration is open and accepts the campaign terms. A campaign participation record is created. | M |
| PRT-3 | A participant can be in several campaigns at once. | M |
| PRT-4 | Staff can list, search (name, email, number), filter by campaign and view a participant's history, submissions and votes received. | M |
| PRT-5 | A super admin can suspend an account. A campaign admin can disqualify a participant from a specific campaign and must record a reason. | M |
| PRT-6 | Votes for a disqualified participant stop counting in all leaderboards for that campaign. | M |

### 3.5 Submissions and moderation (SUB)
| ID | Requirement | Pri |
|---|---|---|
| SUB-1 | Submission wizard: choose campaign → choose week → read instructions → upload media → add title and caption → preview → submit. | M |
| SUB-2 | Accepted formats: images JPG/JPEG, PNG, WebP; videos MP4, MOV, WebM. The type is validated by extension, MIME type and magic bytes. | M |
| SUB-3 | Per-week limits on image count, video count and file size apply on both client and server. | M |
| SUB-4 | Uploads show progress. Videos and files over 6 MB use resumable (TUS) upload. Errors are clear and actionable. | M |
| SUB-10 | **Videos are compressed in the browser before upload** (WebCodecs; MP4/H.264, up to 720p) to fit the storage limit (target ≤ 45 MB under the 50 MB cap). Videos already under the target upload unchanged. Each week has a **maximum video length, default 90 seconds**, checked before compression. Unsupported browsers or results that are still too large get a clear "trim your video" message. The server still enforces the 50 MB limit. | M |
| SUB-5 | Files go to private storage. Metadata is recorded: original filename, storage path, type, MIME, size, upload date, participant, campaign and week. | M |
| SUB-6 | Statuses are Draft, Pending Review, Approved, Rejected, Flagged and Withdrawn. One submission per participant per week; it can hold several media files. | M |
| SUB-7 | Moderators and admins approve, reject (reason required) or flag. Every transition is logged with its actor. | M |
| SUB-8 | Participants see moderation feedback and can withdraw a submission that hasn't been approved, or fix a rejected one and resubmit while the window is open. | M |
| SUB-9 | Only approved submissions appear publicly and are eligible for votes. | M |

### 3.6 Public gallery (GAL)
| ID | Requirement | Pri |
|---|---|---|
| GAL-1 | Responsive grid of approved submissions with filters for campaign, week/theme and media type, plus participant search. | M |
| GAL-2 | Image preview, video playback, a detail modal with a shareable full-page route, and a link to the participant's profile. | M |
| GAL-3 | Infinite scrolling with cursor pagination. Thumbnails and responsive sizes load first. | M |
| GAL-4 | Vote button on cards and detail pages. Totals are shown only when the campaign allows it. | M |
| GAL-5 | Participant profile shows avatar, number, bio, approved entries and weekly performance. | M |

### 3.7 Voting (VOT)
| ID | Requirement | Pri |
|---|---|---|
| VOT-1 | **Anonymous, device-based voting.** No sign-up or login is needed. The voter is identified by a random device ID kept in a signed, httpOnly first-party cookie; signed-in users are identified by their account instead. Default rules: one vote per voter per participant per week; voting for several participants is allowed; approved submissions only; within the voting window; disqualified participants cannot receive votes; signed-in participants cannot vote for themselves; suspended accounts cannot vote. | M |
| VOT-2 | Configurable per campaign: strategy (`per_participant_per_week`, `once_per_week`, `multiple`), daily cap for `multiple`, whether signed-in participants may vote, whether totals are public, and per-IP caps (votes per IP per participant per week, votes per IP per hour). `voter_verification` is fixed to `device` in v1; the column exists so email/SMS codes can be added later. | M |
| VOT-3 | Votes are cast only through a server-side process. Each vote is validated against campaign, week, participant, submission and voter in a single transaction. | M |
| VOT-4 | Duplicates and races are prevented by database constraints and locking, not by UI state. | M |
| VOT-5 | Turnstile on **every** vote, plus per-device, per-IP and per-network (IP /24 or /48) rate limits and caps. | M |
| VOT-6 | Every attempt (accepted or rejected) is written to the vote audit log with a reason code. | M |
| VOT-7 | Suspicious patterns are flagged for review: many device IDs from one IP or network, vote bursts for one participant, identical user agents at high volume, votes immediately after the voting window opens from new devices. Staff can bulk-invalidate a flagged cluster with a reason. | M |
| VOT-8 | Admins can invalidate a vote (reason required) or restore it. Totals update immediately. | M |
| VOT-9 | Clients can never submit or edit vote totals. | M |
| VOT-10 | The device's own vote state ("You voted") is shown on cards, so voters see what they've already voted for this week. | M |
| VOT-11 | Privacy: raw IPs and device IDs are never stored, only salted hashes. Vote hashes are purged 90 days after a campaign completes. The voting cookie is strictly necessary and is disclosed in the privacy notice. | M |

### 3.8 Leaderboards (LDB)
| ID | Requirement | Pri |
|---|---|---|
| LDB-1 | The weekly leaderboard counts valid votes per participant for one campaign week and shows position, image, name, number, votes and movement. | M |
| LDB-2 | The overall leaderboard counts cumulative valid votes per participant for the campaign and shows position, image, name, total and a weekly breakdown. | M |
| LDB-3 | Tie policy (identical for weekly and overall): standard competition ranking (1, 2, 2, 4). Tied entries are listed in ascending participant number. | M |
| LDB-4 | Leaderboards update when votes are cast or invalidated. Clients refresh live. | M |
| LDB-5 | Leaderboards are isolated per campaign. Disqualified participants are excluded. | M |
| LDB-6 | Snapshots are taken hourly during voting and at week close, to compute ranking movement. | S |

### 3.9 Admin media library and exports (MED)
| ID | Requirement | Pri |
|---|---|---|
| MED-1 | View all media for the campaigns the user can access. Filter by campaign, week, participant, media type and status. | M |
| MED-2 | Preview images, play videos, and download single files through short-lived signed URLs. | M |
| MED-3 | Select several files, or a whole week or campaign, and export as ZIP. A background job builds the ZIP and preserves `campaign/week-NN/participant/` folders. | M |
| MED-4 | Export history shows who requested it, when, the scope, size, status and a download link until it expires. | M |

### 3.10 Notifications (NTF)
| ID | Requirement | Pri |
|---|---|---|
| NTF-1 | In-app notifications for these events: campaign published, registration opened, new weekly theme, submission received/approved/rejected, submission deadline approaching, voting opened, voting closing soon, campaign completed, final leaderboard published. | M |
| NTF-2 | The user can list notifications, see the unread count, mark one or all as read, and set preferences. | M |
| NTF-3 | A channel-agnostic outbox allows email and SMS to be added later without changing the code that emits events. | M |

### 3.11 Analytics and reporting (RPT)
| ID | Requirement | Pri |
|---|---|---|
| RPT-1 | Dashboard KPIs: total and active campaigns, participants, submissions (total/approved/pending), total votes. | M |
| RPT-2 | Charts: votes by week, votes by participant, submissions over time, engagement, top performers. | M |
| RPT-3 | Campaign-scoped reporting for campaign admins. | M |
| RPT-4 | Exports (CSV and XLSX): participants, submissions, weekly votes, overall leaderboard, campaign summary. | M |

### 3.12 User and permission management (USR)
| ID | Requirement | Pri |
|---|---|---|
| USR-1 | A super admin lists and searches users, grants or revokes super admin, and suspends or reinstates accounts. | M |
| USR-2 | A super admin assigns campaign administrators and moderators per campaign and toggles moderator permissions (e.g. `can_edit_voting`). | M |
| USR-3 | Platform settings (support email, default limits, maintenance banner) are editable by super admins only. | S |
| USR-4 | Privileged admin actions are recorded in an audit log. | M |

## 4. Non-functional requirements
| Area | Requirement |
|---|---|
| Security | RLS on every table; server-side authorisation; the service role key never reaches the browser. See [07](07-security.md). |
| Vote integrity | Anonymous voting is a deliberate trade-off: less friction in exchange for weaker identity. Layered limits (Turnstile, device, IP, network caps, anomaly review) bound the damage, but a determined cheater with many browsers and networks can add some votes. See S1/S2 in [07](07-security.md). |
| Performance | Public pages are server-rendered with cached reads. Gallery first paint < 2.5 s LCP on 4G. Vote round-trip < 800 ms p95. |
| Scalability | Indexed vote counting (trigger-maintained tallies). Media goes directly to storage, never through app servers. |
| Availability | Stateless app on Vercel. The scheduler is idempotent and safe to re-run. |
| Accessibility | WCAG 2.2 AA: keyboard navigation, focus rings, alt text required on uploads (caption fallback), reduced motion respected. |
| Responsiveness | Mobile-first. Tested at 375, 768, 1280 and 1536 px. |
| Theming | Borges brand: light and dark modes. |
| Auditability | Moderation, vote and admin actions are logged append-only. |
| Data integrity | Migrations are the only way to change the schema. No editable derived totals. |

## 5. State models

**Campaign:**
```
draft ──publish──▶ published ──(registration opens)──▶ upcoming ──(start date)──▶ active ──(end date)──▶ completed ──▶ archived
                     │                                    │                         │  ▲
                     └──────────── cancel ────────────────┴──────── pause ──────────▶ paused (resume ▶ previous)
Any non-completed status ──cancel──▶ cancelled
```

**Week:** `draft → scheduled (published) → open (submissions) → submissions_closed → voting → closed`. Admin actions can move a week forward early. The scheduler applies the date windows.

**Submission:**
```
draft ──submit──▶ pending_review ──approve──▶ approved ──flag──▶ flagged
  ▲                    │   └──reject──▶ rejected ──edit+resubmit──▶ pending_review
  └─(edit)             └──flag──▶ flagged ──approve/reject──▶ …
draft / pending_review / rejected ──withdraw──▶ withdrawn
```
Votes stay attached to a flagged submission but stop counting while it is flagged. They count again if it is re-approved.

## 6. Business rules summary
1. Vote eligibility is evaluated at cast time and again at count time. Counting excludes invalidated votes, disqualified participants and non-approved submissions.
2. A participant can be ranked in a week only if they have an approved submission for that week.
3. A campaign's voting rules lock once its first vote has been cast. Changes after that need a super admin and are audited.
4. All timestamps are stored in UTC and shown in the viewer's local time zone. Admins enter campaign schedules in the platform's default time zone (set in platform settings, default UTC).
