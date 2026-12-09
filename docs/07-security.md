# 07 · Security Risks & Mitigations

## Threat model summary
Valuable assets: **vote integrity** (the outcome of a competition), **private media** (unreleased and possibly personal content), **personal data** (names, emails, phones), **admin capability**.

Likely adversaries:
- contestants inflating their own votes (bots, scripts, clearing cookies, switching browsers, devices or VPNs);
- curious users probing other people's data;
- uploaders of malicious files;
- compromised staff accounts.

## Risk register
| # | Risk | Likelihood | Impact | Mitigation | Verified by |
|---|---|---|---|---|---|
| S1 | Ballot stuffing with scripts or bots | High | High | Turnstile on **every** vote (action + hostname checked); per-device, per-IP and per-network rate limits inside `cast_vote`; strategy dedupe keys under a partial unique index; advisory lock per voter-week | DB vote matrix; route handler tests |
| S2 | Repeat voting by resetting identity (anonymous voting) | **High** | High | **Accepted residual risk** of no-account voting. Signed device cookie (forging fails the HMAC); per-IP-per-participant weekly cap (default 5) and per-network hourly caps; `detect_suspicious_votes` flags many devices per IP/network, bursts for one participant and repeated UAs; staff bulk-invalidate clusters with a reason; optional hiding of live totals removes the feedback loop. Upgrade path: `voter_verification` = `email_otp`/`sms_otp` | DB flag tests; admin votes screen |
| S3 | Forged totals or direct table writes | Medium | Critical | No insert/update/delete grants on tallies, snapshots or votes for `anon`/`authenticated`; votes only via the server route → definer RPC executable by service_role only; totals derived | DB privilege tests |
| S4 | Client-supplied IDs or roles trusted | Medium | High | All functions derive the actor from `auth.uid()` or a verified JWT; roles read from tables; Zod parsing on every action | code review checklist; pgTAP |
| S5 | RLS gap exposes another campaign's data | Medium | High | Deny-by-default (RLS on every table); policies keyed on `has_campaign_role`; matrix tests for each role, with admin A vs campaign B | pgTAP RLS suite |
| S6 | `security definer` abuse (search_path hijack) | Low | High | `set search_path = ''`, fully qualified names, explicit `revoke execute … from public` and minimal grants | migration lint + Supabase advisors |
| S7 | Service role key leak | Low | Critical | Used only in `lib/supabase/admin.ts` (`import 'server-only'`), `server/` modules and API route handlers; not `NEXT_PUBLIC_`; ESLint `no-restricted-imports` blocks the admin client in client components | lint rule; build |
| S8 | Malicious uploads (polyglots, HTML/SVG, oversized) | Medium | Medium | Allow-list of MIME types per bucket; magic-byte validation on the server before media is registered (`registerMedia`, objects that fail are deleted); random object names; size limits at bucket, week and client level; downloads served with `Content-Disposition: attachment`; SVG never accepted | unit tests (`sniff`), DB tests |
| S9 | Private media leakage | Medium | High | Private buckets only; storage RLS mirrors submission status; short-lived signed URLs (1 h display, 5 min download); paths never rendered | e2e checks that a rejected item's URL is denied |
| S10 | Submissions outside the window | Medium | Medium | Window check in submission RLS, a trigger and storage insert policy; exceptions are explicit and expire | pgTAP |
| S11 | Race conditions (double votes, numbering, reorder) | Medium | Medium | Transactions, advisory locks, sequences, deferrable unique constraints | pgTAP concurrency test (two sessions) |
| S12 | Export endpoint abuse or resource exhaustion | Low | Medium | Only the RPC can queue an export (staff-checked); job route requires `JOBS_SECRET`; streaming (no buffering); one active export per user; selection capped at 5000 files | route tests |
| S13 | XSS / injection | Low | High | React escaping; markdown rendered with a sanitising renderer (no raw HTML); parameterised queries; strict CSP, `X-Content-Type-Options`, `Referrer-Policy`, `frame-ancestors 'none'` | header test |
| S14 | Account takeover | Low | High | Google sign-in only: no passwords stored or resettable here, so Google's protections (2-step verification, suspicious-login detection) apply; email/password provider disabled server-side so it can't be used via the API; PKCE OAuth flow with `safeNext` redirect validation; sessions revoked on suspend | config review |
| S15 | Suspended or disqualified actors continue acting | Medium | Medium | Status checked in RLS helpers and every RPC; sessions revoked on suspend via the admin API | pgTAP |
| S16 | Privacy (PII exposure) | Medium | Medium | Public views expose only display name, avatar, number and bio; email and phone are staff-only; IPs, networks and device IDs stored only as salted hashes, purged 90 days after the campaign; voting cookie disclosed as strictly necessary; exports staff-only and expiring | RLS tests |
| S17 | Staff misuse | Low | High | Append-only audit logs for moderation, votes and admin actions; least privilege per campaign | audit log viewer |
| S18 | Scheduler or job failure leaves inconsistent state | Low | Medium | Idempotent scheduler; reconcile job for tallies; stuck-job re-queue | pgTAP idempotency |

## Secure development checklist (applies to every PR)
- [ ] New table: RLS enabled, policies written, pgTAP tests added for each role.
- [ ] New definer function: `search_path=''`, `revoke execute from public`, grants are minimal, actor derived from `auth.uid()`.
- [ ] New action or route: Zod parse, authorisation check, `Result` errors without internal details.
- [ ] No service-role usage outside `server-only` modules.
- [ ] No storage path or signed URL with a lifetime over 1 h is sent to the client.
- [ ] Supabase advisors (security and performance) are clean before release.
