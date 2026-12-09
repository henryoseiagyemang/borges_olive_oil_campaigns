-- ════════════════════════════════════════════════════════════════════════════
-- Phase 10 · Analytics & reports
--
-- Scope: p_campaign = one campaign, or null = every campaign the caller
-- manages (all campaigns for super admins). Dashboards: campaign staff.
-- Report datasets (contain personal data): campaign admins / super admins.
-- ════════════════════════════════════════════════════════════════════════════

-- Campaign ids in scope for the caller.
create or replace function public.analytics_scope(p_campaign uuid default null)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.id from public.campaigns c
   where c.deleted_at is null
     and (p_campaign is null or c.id = p_campaign)
     and public.is_campaign_staff(c.id);
$$;
revoke execute on function public.analytics_scope(uuid) from public, anon, authenticated;

create or replace function public.dashboard_stats(p_campaign uuid default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with scope as (select id from public.analytics_scope(p_campaign) as id)
  select jsonb_build_object(
    'campaigns', (select count(*) from scope),
    'active_campaigns', (select count(*) from public.campaigns c where c.id in (select id from scope) and c.status = 'active'),
    'participants', (select count(distinct cp.participant_id) from public.campaign_participants cp
                      where cp.campaign_id in (select id from scope) and cp.status = 'active'),
    'submissions', (select count(*) from public.submissions s
                     where s.campaign_id in (select id from scope) and s.deleted_at is null and s.status <> 'draft'),
    'approved', (select count(*) from public.submissions s
                  where s.campaign_id in (select id from scope) and s.deleted_at is null and s.status = 'approved'),
    'pending', (select count(*) from public.submissions s
                 where s.campaign_id in (select id from scope) and s.deleted_at is null and s.status = 'pending_review'),
    'votes', (select count(*) from public.votes v where v.campaign_id in (select id from scope) and v.status = 'valid'),
    'voters', (select count(distinct v.voter_key) from public.votes v where v.campaign_id in (select id from scope) and v.status = 'valid'),
    'media_files', (select count(*) from public.submission_media m where m.campaign_id in (select id from scope)),
    'media_bytes', (select coalesce(sum(m.size_bytes), 0) from public.submission_media m where m.campaign_id in (select id from scope))
  );
$$;

-- Votes and entries per week (one campaign).
create or replace function public.weekly_breakdown(p_campaign uuid)
returns table (week_number smallint, theme_title text, status public.week_status, entries bigint, approved bigint, votes bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select w.week_number, w.theme_title, w.status,
         (select count(*) from public.submissions s where s.campaign_week_id = w.id and s.deleted_at is null and s.status <> 'draft'),
         (select count(*) from public.submissions s where s.campaign_week_id = w.id and s.deleted_at is null and s.status = 'approved'),
         (select count(*) from public.votes v where v.campaign_week_id = w.id and v.status = 'valid')
    from public.campaign_weeks w
   where w.campaign_id = p_campaign and w.status <> 'draft' and public.is_campaign_staff(p_campaign)
   order by w.week_number;
$$;

-- Daily activity over the last N days (in scope): new participations, submissions, votes.
create or replace function public.activity_series(p_campaign uuid default null, p_days integer default 30)
returns table (day date, joins bigint, submissions bigint, votes bigint)
language sql
stable
security definer
set search_path = ''
as $$
  with scope as (select id from public.analytics_scope(p_campaign) as id),
  days as (
    select generate_series((now() at time zone 'UTC')::date - (least(greatest(p_days, 7), 180) - 1),
                           (now() at time zone 'UTC')::date, interval '1 day')::date as day
  )
  select d.day,
         (select count(*) from public.campaign_participants cp
           where cp.campaign_id in (select id from scope) and (cp.joined_at at time zone 'UTC')::date = d.day),
         (select count(*) from public.submissions s
           where s.campaign_id in (select id from scope) and s.deleted_at is null
             and (s.submitted_at at time zone 'UTC')::date = d.day),
         (select count(*) from public.votes v
           where v.campaign_id in (select id from scope) and v.status = 'valid'
             and (v.created_at at time zone 'UTC')::date = d.day)
    from days d
   order by d.day;
$$;

-- Engagement for one campaign.
create or replace function public.engagement_stats(p_campaign uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with cps as (
    select cp.id from public.campaign_participants cp where cp.campaign_id = p_campaign and cp.status = 'active'
  ), active_weeks as (
    select w.id from public.campaign_weeks w where w.campaign_id = p_campaign and w.status in ('submissions_closed', 'voting', 'closed')
  ), entries as (
    select s.campaign_participant_id, count(*) as n
      from public.submissions s
     where s.campaign_id = p_campaign and s.deleted_at is null and s.status not in ('draft', 'withdrawn')
     group by 1
  )
  select case when public.is_campaign_staff(p_campaign) then jsonb_build_object(
    'participants', (select count(*) from cps),
    'with_entry', (select count(*) from entries where campaign_participant_id in (select id from cps)),
    'avg_entries', (select round(coalesce(avg(n), 0), 2) from entries),
    'finished_weeks', (select count(*) from active_weeks),
    'submission_rate', (
      select case when (select count(*) from cps) * (select count(*) from active_weeks) = 0 then null
             else round(100.0 * count(*) / ((select count(*) from cps) * (select count(*) from active_weeks)), 1) end
        from public.submissions s
       where s.campaign_week_id in (select id from active_weeks) and s.deleted_at is null
         and s.status not in ('draft', 'withdrawn') and s.campaign_participant_id in (select id from cps)),
    'approval_rate', (
      select case when count(*) filter (where s.status in ('approved', 'rejected')) = 0 then null
             else round(100.0 * count(*) filter (where s.status = 'approved')
                        / count(*) filter (where s.status in ('approved', 'rejected')), 1) end
        from public.submissions s where s.campaign_id = p_campaign and s.deleted_at is null)
  ) end;
$$;

-- ── Report datasets (campaign admins; contain personal data) ───────────────
create or replace function public.report_participants(p_campaign uuid)
returns table (participant_number text, full_name text, email text, phone text, status public.participation_status,
               joined_at timestamptz, accepted_terms_at timestamptz, entries bigint, approved_entries bigint, valid_votes bigint,
               disqualified_reason text)
language sql
stable
security definer
set search_path = ''
as $$
  select pa.participant_number, pr.full_name, pr.email::text, pr.phone, cp.status, cp.joined_at, cp.accepted_terms_at,
         (select count(*) from public.submissions s where s.campaign_participant_id = cp.id and s.deleted_at is null and s.status <> 'draft'),
         (select count(*) from public.submissions s where s.campaign_participant_id = cp.id and s.deleted_at is null and s.status = 'approved'),
         (select count(*) from public.votes v where v.campaign_participant_id = cp.id and v.status = 'valid'),
         cp.disqualified_reason
    from public.campaign_participants cp
    join public.participants pa on pa.id = cp.participant_id
    join public.profiles pr on pr.id = pa.user_id
   where cp.campaign_id = p_campaign and public.is_campaign_admin(p_campaign)
   order by pa.participant_number;
$$;

create or replace function public.report_submissions(p_campaign uuid)
returns table (week_number smallint, theme_title text, participant_number text, full_name text, title text, caption text,
               status public.submission_status, rejection_reason text, submitted_at timestamptz, approved_at timestamptz,
               photos bigint, videos bigint, valid_votes integer, submission_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select w.week_number, w.theme_title, pa.participant_number, pr.full_name, s.title, s.caption, s.status, s.rejection_reason,
         s.submitted_at, s.approved_at,
         (select count(*) from public.submission_media m where m.submission_id = s.id and m.kind = 'image'),
         (select count(*) from public.submission_media m where m.submission_id = s.id and m.kind = 'video'),
         coalesce(t.valid_votes, 0), s.id
    from public.submissions s
    join public.campaign_weeks w on w.id = s.campaign_week_id
    join public.campaign_participants cp on cp.id = s.campaign_participant_id
    join public.participants pa on pa.id = cp.participant_id
    join public.profiles pr on pr.id = pa.user_id
    left join public.participant_week_tallies t
      on t.campaign_week_id = s.campaign_week_id and t.campaign_participant_id = s.campaign_participant_id
   where s.campaign_id = p_campaign and s.deleted_at is null and s.status <> 'draft' and public.is_campaign_admin(p_campaign)
   order by w.week_number, pa.participant_number;
$$;

-- Weekly rankings for every voting/closed week (staff view: always with counts).
create or replace function public.report_weekly_votes(p_campaign uuid)
returns table (week_number smallint, theme_title text, rank_position integer, participant_number text, full_name text,
               entry_title text, valid_votes integer)
language sql
stable
security definer
set search_path = ''
as $$
  select w.week_number, w.theme_title, r.rank_position, pa.participant_number, pr.full_name, s.title, r.votes
    from public.campaign_weeks w
    cross join lateral public.compute_week_ranking(w.id) r
    join public.campaign_participants cp on cp.id = r.campaign_participant_id
    join public.participants pa on pa.id = cp.participant_id
    join public.profiles pr on pr.id = pa.user_id
    join public.submissions s on s.id = r.submission_id
   where w.campaign_id = p_campaign and w.status in ('voting', 'closed') and public.is_campaign_admin(p_campaign)
   order by w.week_number, r.rank_position, pa.participant_number;
$$;

create or replace function public.report_overall(p_campaign uuid)
returns table (rank_position integer, participant_number text, full_name text, email text, valid_votes integer,
               weeks_entered integer, weekly jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select r.rank_position, pa.participant_number, pr.full_name, pr.email::text, r.votes,
         jsonb_array_length(r.weekly), r.weekly
    from public.compute_overall_ranking(p_campaign) r
    join public.campaign_participants cp on cp.id = r.campaign_participant_id
    join public.participants pa on pa.id = cp.participant_id
    join public.profiles pr on pr.id = pa.user_id
   where public.is_campaign_admin(p_campaign)
   order by r.rank_position, pa.participant_number;
$$;

-- Records who downloaded which report (personal data leaves the platform).
create or replace function public.log_report_export(p_campaign uuid, p_report text, p_format text, p_rows integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_campaign_admin(p_campaign) then
    raise exception 'Only campaign administrators can export reports' using errcode = '42501';
  end if;
  perform public.write_audit('report.exported', 'campaign', p_campaign, p_campaign,
                             jsonb_build_object('report', p_report, 'format', p_format, 'rows', p_rows));
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.dashboard_stats(uuid)',
    'public.weekly_breakdown(uuid)',
    'public.activity_series(uuid, integer)',
    'public.engagement_stats(uuid)',
    'public.report_participants(uuid)',
    'public.report_submissions(uuid)',
    'public.report_weekly_votes(uuid)',
    'public.report_overall(uuid)',
    'public.log_report_export(uuid, text, text, integer)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;
