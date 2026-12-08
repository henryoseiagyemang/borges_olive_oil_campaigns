# 03 · Role & Permission Matrix

## Principles
1. **The database is the authority.** Every rule below is enforced by RLS policies or by `security definer` functions that check `auth.uid()`. UI checks only hide controls.
2. **Roles live in tables, not tokens.** Global roles are stored in `user_roles` and campaign roles in `campaign_admins`. Helper functions read them on each request, so revoking a role takes effect immediately.
3. **Campaign scoping.** Staff rights apply only to campaigns listed for them in `campaign_admins`. Super admins bypass this scoping.
4. **Suspension overrides everything.** `profiles.account_status = 'suspended'` blocks voting, submitting, joining and all staff actions.

## Roles
| Role | Stored in | Scope |
|---|---|---|
| Super Administrator | `user_roles.role = 'super_admin'` | Global |
| Campaign Administrator | `campaign_admins.role = 'campaign_admin'` | One campaign per row |
| Moderator | `campaign_admins.role = 'moderator'` (+ `permissions`) | One campaign per row |
| Participant | has a `participants` row; joins via `campaign_participants` | Own data |
| Public Voter | anyone, including `anon` (no account); identified by a signed device cookie | Own device's votes |
| Visitor | `anon` | Published content only |

## Capability matrix
✅ allowed · ◐ conditional (see note) · — denied

| # | Capability | Super | Camp. Admin | Moderator | Participant | Voter | Visitor |
|---|---|---|---|---|---|---|---|
| 1 | Create campaign | ✅ | — | — | — | — | — |
| 2 | Delete (soft) campaign | ✅ | — | — | — | — | — |
| 3 | Edit campaign details | ✅ | ✅ | — | — | — | — |
| 4 | Publish / pause / resume / complete / archive / cancel | ✅ | ✅ | — | — | — | — |
| 5 | Assign campaign admins & moderators | ✅ | — | — | — | — | — |
| 6 | Create / edit / reorder / publish weeks | ✅ | ✅ | — | — | — | — |
| 7 | Open / close submissions & voting manually | ✅ | ✅ | — | — | — | — |
| 8 | Edit voting rules & campaign settings | ✅ | ◐¹ | ◐² | — | — | — |
| 9 | View participants & history (campaign) | ✅ | ✅ | ✅ | ◐³ | — | — |
| 10 | Disqualify / reinstate participant in campaign | ✅ | ✅ | — | — | — | — |
| 11 | Suspend / reinstate account (global) | ✅ | — | — | — | — | — |
| 12 | Review queue, approve / reject / flag | ✅ | ✅ | ✅ | — | — | — |
| 13 | Grant late-submission exception | ✅ | ✅ | — | — | — | — |
| 14 | Join campaign (registration window) | — | — | — | ✅ | ◐⁴ | — |
| 15 | Create / edit / withdraw own submission | — | — | — | ◐⁵ | — | — |
| 16 | View own submissions & moderation feedback | — | — | — | ✅ | — | — |
| 17 | View approved submissions, profiles, leaderboards | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| 18 | See vote totals publicly | ◐⁶ | ◐⁶ | ◐⁶ | ◐⁶ | ◐⁶ | ◐⁶ |
| 19 | Cast vote | ◐⁷ | ◐⁷ | ◐⁷ | ◐⁸ | ◐⁷ | ◐⁷ |
| 20 | View vote records & audit log (campaign) | ✅ | ✅ | ◐⁹ | — | — | — |
| 21 | Invalidate / restore vote | ✅ | ✅ | — | — | — | — |
| 22 | Media library, single download | ✅ | ✅ | ✅ (view) | own | — | — |
| 23 | ZIP export & export history | ✅ | ✅ | — | — | — | — |
| 24 | Analytics & report exports | ✅ (all) | ✅ (own campaigns) | — | own stats | — | — |
| 25 | Manage users, super-admin role | ✅ | — | — | — | — | — |
| 26 | Platform settings | ✅ | — | — | — | — | — |
| 27 | Read / mark own notifications | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| 28 | Edit own profile | ✅ | ✅ | ✅ | ✅ | ✅ | — |

Notes:
1. Voting rules become read-only for campaign admins once `rules_locked_at` is set, i.e. after the first vote. After that only a super admin can change them, and the change is audited.
2. A moderator can edit voting rules only if `campaign_admins.permissions->>'can_edit_voting' = 'true'`.
3. A participant can view only their own participation records.
4. Any active user can become a participant by completing the participant profile, then join.
5. Only while the week's submission window is open (or an unexpired exception exists), the participation is `active`, and the account is not suspended. Withdrawal is allowed before approval.
6. Visible to everyone if `campaign_settings.public_vote_totals` is set. Staff always see totals in the admin views.
7. No account needed. Requires the voting window to be open, a valid Turnstile token, a valid device cookie (issued on first vote), the strategy's limits and the IP caps. A signed-in user votes under their account and must not be suspended.
8. As in 7, plus `participants_can_vote = true` for that campaign when signed in. A signed-in participant can never vote for their own entry. (While signed out they look like any visitor; the IP caps and anomaly review cover this.)
9. Aggregate statistics only.

## RLS policy map (summary)
| Table | anon | authenticated (self) | campaign staff | super admin |
|---|---|---|---|---|
| profiles | select public columns via `v_public_profiles` only | select/update own row (not status) | select profiles of their campaigns' participants | all |
| user_roles | — | select own | — | all |
| campaigns | select status ∉ (draft) and not deleted | same | select/update assigned | all |
| campaign_admins | — | select own rows | select rows of own campaigns | all |
| campaign_settings | select if campaign visible | same | select/update (via function for rules) | all |
| campaign_weeks | select if campaign visible and week status ≠ draft | same | all on assigned | all |
| participants | select via public view | select/insert own | select for own campaigns | all |
| campaign_participants | select active ones of visible campaigns (public view) | select own; insert via `join_campaign()` | select/update assigned | all |
| submissions | select approved (public view) | CRUD own within the window (trigger guards status) | select; update via `transition_submission()` | all |
| submission_media | select where submission approved | CRUD own while the submission is draft/rejected | select | all |
| moderation_logs | — | select own submissions' logs | select/insert via function | all |
| votes | — (cast only via the server route → `cast_vote`) | — | select | all |
| vote_audit_logs | — | — | select | all |
| participant_week_tallies | select (totals hidden in views when not public) | same | same | same |
| notifications | — | select/update(read_at) own | — | own |
| media_exports | — | — | select own campaigns; insert via function | all |
| platform_settings | select public keys | same | same | all |
| audit_logs | — | — | select own campaigns | all |

## Storage policy map
| Bucket | Insert | Select | Update/Delete |
|---|---|---|---|
| submissions | owner under own `{campaign}/{week}/{cp}/` prefix, while the submission window is open or an exception exists | owner; staff of the campaign; anyone if the linked media's submission is approved | owner while the submission is draft/rejected; staff |
| campaign-assets | staff of the campaign | anyone for visible campaigns | staff |
| avatars | own `{uid}/` folder | anyone | own |
| exports | service role only | requester and staff of the campaign | service role |
