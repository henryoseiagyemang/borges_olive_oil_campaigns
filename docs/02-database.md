# 02 · Database Schema & Data Dictionary

PostgreSQL 17 on Supabase. The source of truth is `supabase/migrations/*.sql`; this document describes the intent and must be kept in sync with the migrations.

## Conventions
- **Keys:** `id uuid primary key default gen_random_uuid()`. The exceptions are `profiles.id`, which equals `auth.users.id`, and natural composite keys on derived tables.
- **Timestamps:** `created_at timestamptz not null default now()` and `updated_at timestamptz not null default now()`, maintained by the `public.set_updated_at()` trigger.
- **Soft delete:** a `deleted_at timestamptz` column on `profiles`, `campaigns` and `submissions`. Public policies filter on `deleted_at is null`.
- **Enums:** statuses use PostgreSQL enums. Free-form constrained values use `check` constraints.
- **RLS:** enabled on every table in `public`. Tables without policies are therefore deny-all.
- **Function security:** all functions use `security invoker` unless noted. Every `security definer` function sets `search_path = ''` and uses fully qualified names.
- **Grants:** derived tables (`participant_week_tallies`, `leaderboard_snapshots`, `rate_limit_hits`, `scheduler_events`) have no insert, update or delete grants for `anon` or `authenticated`.

## Entity overview
```
auth.users 1─1 profiles 1─0..1 participants 1─* campaign_participants *─1 campaigns
profiles 1─* user_roles                        │                         │ 1─1 campaign_settings
profiles 1─* campaign_admins *─1 campaigns     │                         │ 1─* campaign_weeks
                                               │ 1─* submissions *─1 campaign_weeks
                                               │        1─* submission_media
                                               │        1─* moderation_logs
votes *─1 campaign_participants, submissions, campaign_weeks, campaigns, profiles(voter_user, optional)
votes ─▶ (trigger) participant_week_tallies ─▶ v_weekly_leaderboard / v_overall_leaderboard
profiles 1─* notifications 1─* notification_deliveries
profiles 1─* media_exports *─1 campaigns
```

## Enums
| Enum | Values |
|---|---|
| `app_role` | `super_admin` |
| `campaign_role` | `campaign_admin`, `moderator` |
| `account_status` | `active`, `suspended` |
| `campaign_status` | `draft`, `published`, `upcoming`, `active`, `paused`, `completed`, `archived`, `cancelled` |
| `week_status` | `draft`, `scheduled`, `open`, `submissions_closed`, `voting`, `closed` |
| `participation_status` | `active`, `disqualified`, `withdrawn` |
| `submission_status` | `draft`, `pending_review`, `approved`, `rejected`, `flagged`, `withdrawn` |
| `media_kind` | `image`, `video` |
| `vote_status` | `valid`, `invalidated` |
| `export_status` | `queued`, `processing`, `ready`, `failed`, `expired` |
| `notification_channel` | `in_app`, `email`, `sms` |
| `delivery_status` | `pending`, `sent`, `failed`, `skipped` |

---

## Data dictionary

### profiles
One row per auth user, created by the `on_auth_user_created` trigger.

| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid PK | no | FK → `auth.users.id` on delete cascade |
| email | citext | no | mirrored from auth; unique |
| full_name | text | no | 2–120 chars |
| phone | text | yes | E.164-ish; check `^\+?[0-9 ()-]{7,20}$` |
| avatar_path | text | yes | object path in the `avatars` bucket |
| bio | text | yes | ≤ 500 chars |
| account_status | account_status | no | default `active` |
| suspended_reason | text | yes | required when suspended (check) |
| email_verified_at | timestamptz | yes | mirrored from `auth.users.email_confirmed_at` by trigger |
| last_seen_at | timestamptz | yes | |
| created_at, updated_at, deleted_at | timestamptz | | |

Indexes: `lower(full_name)` trigram (search), `email`.

### user_roles
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| user_id | uuid FK → profiles | cascade |
| role | app_role | |
| granted_by | uuid FK → profiles | null for the bootstrap seed |
| created_at | timestamptz | |

Unique `(user_id, role)`.

### campaigns
| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid PK | | |
| title | text | no | 3–150 |
| slug | citext | no | unique; check `^[a-z0-9]+(-[a-z0-9]+)*$` |
| description | text | no | |
| topic | text | no | |
| objective | text | yes | |
| banner_path / thumbnail_path | text | yes | `campaign-assets` bucket |
| start_date / end_date | timestamptz | no | **derived** from weeks (min start / max of week end and voting close); check `end_date > start_date` |
| duration_weeks | smallint | no | **derived** (count of weeks); check 1–52 |
| status | campaign_status | no | default `draft` |
| paused_from_status | campaign_status | yes | restored when resumed |
| registration_opens_at / registration_closes_at | timestamptz | no | check `closes > opens` and `closes <= end_date` |
| terms | text | no | terms and conditions (markdown) |
| timezone | text | no | default `UTC`; IANA name |
| published_at | timestamptz | yes | |
| created_by | uuid FK → profiles | no | |
| created_at, updated_at, deleted_at | | | |

Indexes: `status` where not deleted, `start_date`.

### campaign_admins
Campaign-scoped staff assignments.

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| campaign_id | uuid FK → campaigns | cascade |
| user_id | uuid FK → profiles | cascade |
| role | campaign_role | |
| permissions | jsonb | default `{}`; known keys: `can_edit_voting` (bool) |
| assigned_by | uuid FK → profiles | |
| created_at, updated_at | | |

Unique `(campaign_id, user_id)`. Index `(user_id)`.

### campaign_settings
1:1 with campaigns; created by `create_campaign_with_weeks`.

| Column | Type | Notes |
|---|---|---|
| campaign_id | uuid PK FK → campaigns | cascade |
| voting_rules | jsonb | validated by `is_valid_voting_rules()`; shape below |
| public_vote_totals | boolean | default true |
| voter_verification | text | default `device`; check in (`device`); reserved for `email_otp` / `sms_otp` later |
| participants_can_vote | boolean | default true; applies to signed-in participants (they can never vote for themselves) |
| ip_votes_per_participant_week | smallint | default 5; caps votes from one IP for one participant per week (households and shared Wi-Fi) |
| ip_votes_per_hour | smallint | default 60 |
| default_max_images | smallint | default 5 |
| default_max_videos | smallint | default 1 |
| default_max_file_size_mb | integer | default 500, check 1–2048 |
| default_allowed_media | media_kind[] | default `{image,video}` |
| rules_locked_at | timestamptz | set on first vote |
| created_at, updated_at | | |

`voting_rules` shape:
```json
{ "strategy": "per_participant_per_week" | "once_per_week" | "multiple",
  "daily_cap": 10,              // only for "multiple"
  "rate_limit_per_minute": 20,
  "rate_limit_ip_per_hour": 300 }
```

### campaign_weeks
| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid PK | | |
| campaign_id | uuid FK → campaigns | no | cascade |
| week_number | smallint | no | ≥ 1; unique `(campaign_id, week_number)` **deferrable initially deferred** so reordering works |
| theme_title | text | no | |
| theme_description | text | yes | |
| theme_instructions | text | yes | markdown |
| theme_image_path | text | yes | |
| week_start / week_end | timestamptz | no | check end > start |
| submission_opens_at / submission_deadline | timestamptz | no | check deadline > opens |
| voting_opens_at / voting_closes_at | timestamptz | no | check closes > opens, opens ≥ submission_opens_at |
| allowed_media | media_kind[] | no | non-empty |
| max_images / max_videos | smallint | no | ≥ 0; sum > 0 |
| max_file_size_mb | integer | no | 1–2048 |
| status | week_status | no | default `draft` |
| published_at | timestamptz | yes | |
| created_at, updated_at | | | |

Indexes: `(campaign_id, week_number)`, `(status)`, `(voting_opens_at, voting_closes_at)`.

### participants
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| user_id | uuid FK → profiles | unique |
| participant_number | text | unique; default `'BRG-' || lpad(nextval('participant_number_seq')::text, 6, '0')` |
| registered_at | timestamptz | default now() |
| created_at, updated_at | | |

(Global account status lives on `profiles.account_status`.)

### campaign_participants
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| campaign_id | uuid FK → campaigns | cascade |
| participant_id | uuid FK → participants | cascade |
| status | participation_status | default `active` |
| accepted_terms_at | timestamptz | not null |
| disqualified_reason | text | required when disqualified |
| disqualified_by / disqualified_at | uuid / timestamptz | |
| joined_at | timestamptz | default now() |
| created_at, updated_at | | |

Unique `(campaign_id, participant_id)`.

### submission_exceptions
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| campaign_week_id | uuid FK → campaign_weeks | cascade |
| campaign_participant_id | uuid FK → campaign_participants | cascade |
| reason | text | not null |
| expires_at | timestamptz | not null |
| granted_by | uuid FK → profiles | |
| created_at | timestamptz | |

Unique `(campaign_week_id, campaign_participant_id)`.

### submissions
| Column | Type | Null | Notes |
|---|---|---|---|
| id | uuid PK | | |
| campaign_id | uuid FK → campaigns | no | denormalised; trigger checks it matches week and participation |
| campaign_week_id | uuid FK → campaign_weeks | no | |
| campaign_participant_id | uuid FK → campaign_participants | no | |
| title | text | no | 2–120 |
| caption | text | yes | ≤ 1000 |
| status | submission_status | no | default `draft` |
| rejection_reason | text | yes | required when rejected |
| submitted_at | timestamptz | yes | |
| reviewed_by / reviewed_at | uuid / timestamptz | yes | |
| approved_at | timestamptz | yes | |
| created_at, updated_at, deleted_at | | | |

Unique `(campaign_participant_id, campaign_week_id)` where `deleted_at is null`. Indexes: `(campaign_id, status)`, `(campaign_week_id, status)`, `(status, submitted_at)` for the moderation queue.

### submission_media
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| submission_id | uuid FK → submissions | cascade |
| campaign_id / campaign_week_id / campaign_participant_id | uuid FKs | denormalised for library filters |
| kind | media_kind | |
| storage_path | text | unique; `submissions` bucket |
| thumbnail_path | text | nullable; WebP thumbnail or poster |
| original_filename | text | ≤ 255 |
| mime_type | text | check in the allowed list |
| size_bytes | bigint | > 0 |
| width / height | integer | nullable |
| duration_seconds | numeric(8,2) | videos only |
| alt_text | text | accessibility |
| sort_order | smallint | default 0 |
| uploaded_at | timestamptz | default now() |
| created_at, updated_at | | |

Allowed MIME types: `image/jpeg`, `image/png`, `image/webp`, `video/mp4`, `video/quicktime`, `video/webm`.

### moderation_logs (append-only)
`id, submission_id FK, actor_id FK profiles, from_status, to_status, reason text, created_at`. No update or delete policy.

### votes
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| campaign_id / campaign_week_id / campaign_participant_id / submission_id | uuid FKs | all set by `cast_vote` from the submission |
| voter_key | text | not null. `u:{user_id}` when signed in, otherwise `d:{sha256(salt‖device_id)}` |
| voter_user_id | uuid FK → profiles | nullable; set when the voter was signed in |
| status | vote_status | default `valid` |
| dedupe_key | text | derived from the strategy; see [05](05-architecture.md#voting) |
| ip_hash / ip_net_hash / user_agent_hash | text | salted SHA-256 of IP, of its /24 (IPv4) or /48 (IPv6) network, and of the UA; raw values are never stored. Purged 90 days after the campaign completes |
| invalidated_by / invalidated_at / invalidated_reason | | required together |
| suspicious_flags | text[] | default `{}`; set by detection job |
| created_at, updated_at | | |

Indexes:
- **unique `(dedupe_key)` where `status = 'valid'`**
- `(campaign_week_id, campaign_participant_id)` where valid
- `(voter_key, campaign_week_id)`
- `(ip_hash, campaign_week_id, campaign_participant_id)` where valid (IP caps)
- `(ip_net_hash, created_at desc)`
- `(campaign_id, created_at)`

### vote_audit_logs (append-only)
`id, vote_id FK null, campaign_id, submission_id null, voter_key null, ip_hash null, actor_id null, action text check in ('cast','rejected','invalidated','restored'), reason_code text, metadata jsonb, created_at`.

Reason codes: `ok`, `voter_suspended`, `submission_not_eligible`, `voting_closed`, `campaign_not_active`, `self_vote`, `participants_cannot_vote`, `participant_disqualified`, `duplicate`, `rate_limited`, `ip_cap`, `daily_cap`, `captcha_failed`, `invalid_device`.

### participant_week_tallies (derived, read-only)
PK `(campaign_week_id, campaign_participant_id)`, `campaign_id`, `valid_votes integer not null default 0 check (valid_votes >= 0)`, `updated_at`. Only the `votes` trigger (security definer) writes to it. `reconcile_tallies(campaign_id)` rebuilds it from `votes`.

### leaderboard_snapshots (derived)
`id, campaign_id, campaign_week_id null (null = overall), campaign_participant_id, position int, votes int, taken_at`. Index `(campaign_id, campaign_week_id, taken_at desc)`.

### rate_limit_hits (internal)
PK `(bucket_key text, window_start timestamptz)`, `hits int`. Pruned daily.

### notifications
`id, user_id FK, type text, title text, body text, link text null, data jsonb, read_at null, created_at`. Index `(user_id, created_at desc)` and partial index `(user_id) where read_at is null`.

Types: `campaign_published`, `registration_opened`, `week_published`, `submission_received`, `submission_approved`, `submission_rejected`, `submission_deadline_soon`, `voting_opened`, `voting_closing_soon`, `campaign_completed`, `final_leaderboard`.

### notification_preferences
`id, user_id, type, channel notification_channel, enabled bool default true`. Unique `(user_id, type, channel)`. A missing row means the type is enabled.

### notification_deliveries (outbox)
`id, notification_id FK, channel, status delivery_status default 'pending', attempts int, last_error, sent_at, created_at, updated_at`. In-app rows are inserted as `sent`. Email and SMS rows wait for future workers.

### scheduler_events (internal)
`dedupe_key text PK, created_at`. Ensures each reminder or transition side effect happens only once.

### media_exports
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| requested_by | uuid FK → profiles | |
| campaign_id | uuid FK → campaigns | |
| scope | text | check in (`campaign`, `week`, `selection`) |
| campaign_week_id | uuid | required when scope = week |
| media_ids | uuid[] | required when scope = selection (≤ 5000) |
| status | export_status | default `queued` |
| file_count / total_bytes | int / bigint | |
| include_statuses | submission_status[] | default `{approved}` (not used for selections) |
| parts | jsonb | `[{n, media_ids, bytes, status, path, size}]`; parts are ≤ 45 MB standalone ZIPs |
| attempts / lease_until | int / timestamptz | runner lease (one worker at a time) |
| error | text | |
| started_at / completed_at / expires_at | timestamptz | expires 7 days after completion |
| created_at, updated_at | | |

### platform_settings
`key text PK, value jsonb, updated_by, updated_at`. Seeded keys: `support_email`, `default_timezone`, `maintenance_banner`.

### audit_logs (append-only)
`id, actor_id, action text, entity_type text, entity_id uuid, campaign_id null, diff jsonb, created_at`. Index `(entity_type, entity_id)` and `(campaign_id, created_at desc)`.

---

## Views
| View | Purpose |
|---|---|
| `v_weekly_leaderboard` | One row per (week, participant) with an approved submission in that week. Columns: campaign_id, campaign_week_id, week_number, campaign_participant_id, participant_number, full_name, avatar_path, submission_id, votes, `position` (`rank() over (partition by week order by votes desc)`), sort tiebreak participant_number. Excludes disqualified participants. Uses `security_invoker = true`. |
| `v_overall_leaderboard` | Per campaign participant: sum of eligible weekly votes, `weekly` jsonb `[{week_number, votes}]`, position via the same rank policy. |
| `v_public_submissions` | Approved, non-deleted submissions in published+ campaigns, joined with participant display data. Used by the gallery. |

## Key functions
| Function | Kind | Purpose |
|---|---|---|
| `set_updated_at()` | trigger | timestamps |
| `handle_new_user()` | trigger, definer | creates the profile on sign-up; syncs email verification |
| `is_super_admin(uid)` / `has_campaign_role(campaign, roles[])` / `is_campaign_staff(campaign)` / `current_participant_id()` | definer, stable | RLS helpers |
| `is_valid_voting_rules(jsonb)` | immutable | check constraint |
| `create_campaign_with_weeks(jsonb)` | definer | creates campaign, settings and N weeks atomically |
| `reorder_campaign_weeks(campaign, uuid[])` | definer | renumbers weeks |
| `join_campaign(campaign)` | definer | registration window, terms, suspension checks |
| `transition_submission(id, to, reason)` | definer | moderation state machine, logs, notifications |
| `cast_vote(voter_key, voter_user, submission, ip_hash, ip_net_hash, ua_hash)` | definer, service_role only | the voting engine |
| `invalidate_vote(id, reason)` / `restore_vote(id)` | definer | staff only |
| `apply_vote_tally()` | trigger, definer | maintains tallies |
| `reconcile_tallies(campaign)` | definer | rebuilds tallies |
| `detect_suspicious_votes()` | definer | flags votes |
| `take_leaderboard_snapshot(campaign, week)` | definer | snapshots |
| `run_scheduler()` | definer, pg_cron | status transitions and reminders |
| `emit_notification(user, type, title, body, link, data)` / `notify_campaign(campaign, audience, …)` | definer | notification fan-out |
| `request_media_export(…)` | definer | queues an export |
| `admin_dashboard_stats(campaign null)` and report functions | definer | analytics |

## Storage buckets
| Bucket | Public | Size limit | MIME types | Path |
|---|---|---|---|---|
| `submissions` | no | 2 GiB | images + videos above | `{campaign}/{week}/{campaign_participant}/{submission}/{uuid}.{ext}` and `…/thumbs/{uuid}.webp` |
| `campaign-assets` | **yes** (public marketing images; random object names) | 10 MiB | jpeg, png, webp | `{campaign}/{uuid}.ext`, `{campaign}/weeks/{uuid}.ext` |
| `avatars` | no | 5 MiB | jpeg, png, webp | `{user_id}/{uuid}.ext` |
| `exports` | no | 5 GiB | application/zip | `{export_id}/part-NN.zip` |
