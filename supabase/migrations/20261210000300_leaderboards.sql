-- ════════════════════════════════════════════════════════════════════════════
-- Phase 7 · Leaderboard engine
--
-- Rankings are computed on read from participant_week_tallies (trigger-
-- maintained from valid votes) plus eligibility:
--   • the participant's entry for that week is currently APPROVED,
--   • the participation is active (not disqualified / withdrawn),
--   • the campaign is publicly visible.
--
-- Tie policy (identical everywhere): standard competition ranking,
-- RANK() OVER (ORDER BY votes DESC) → 1, 2, 2, 4; tied rows are listed by
-- participant number ascending.
--
-- Vote counts are returned only when the campaign shows totals publicly, or
-- to the campaign's staff. Positions are always public.
-- ════════════════════════════════════════════════════════════════════════════

create table public.leaderboard_snapshots (
  id                       uuid primary key default gen_random_uuid(),
  campaign_id              uuid not null references public.campaigns (id) on delete cascade,
  campaign_week_id         uuid references public.campaign_weeks (id) on delete cascade, -- null = overall
  campaign_participant_id  uuid not null references public.campaign_participants (id) on delete cascade,
  rank_position                 integer not null check (rank_position >= 1),
  votes                    integer not null check (votes >= 0),
  taken_at                 timestamptz not null default now()
);
create index leaderboard_snapshots_lookup_idx
  on public.leaderboard_snapshots (campaign_id, campaign_week_id, taken_at desc);

alter table public.leaderboard_snapshots enable row level security;
revoke all on public.leaderboard_snapshots from anon, authenticated;

-- Can the caller see raw vote counts for this campaign?
create or replace function public.can_see_vote_totals(p_campaign uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select cs.public_vote_totals from public.campaign_settings cs where cs.campaign_id = p_campaign), false)
      or (auth.uid() is not null and public.is_campaign_staff(p_campaign));
$$;

-- ── Core ranking queries (internal; no visibility filtering of counts) ─────
create or replace function public.compute_week_ranking(p_week uuid)
returns table (campaign_participant_id uuid, submission_id uuid, votes integer, rank_position integer)
language sql
stable
security definer
set search_path = ''
as $$
  select s.campaign_participant_id, s.id, coalesce(t.valid_votes, 0),
         (rank() over (order by coalesce(t.valid_votes, 0) desc))::integer
    from public.submissions s
    join public.campaign_participants cp on cp.id = s.campaign_participant_id and cp.status = 'active'
    left join public.participant_week_tallies t
      on t.campaign_week_id = s.campaign_week_id and t.campaign_participant_id = s.campaign_participant_id
   where s.campaign_week_id = p_week and s.status = 'approved' and s.deleted_at is null;
$$;

create or replace function public.compute_overall_ranking(p_campaign uuid)
returns table (campaign_participant_id uuid, votes integer, weekly jsonb, rank_position integer)
language sql
stable
security definer
set search_path = ''
as $$
  with eligible as (
    -- One row per (participant, week) where their entry is approved.
    select s.campaign_participant_id, w.week_number, coalesce(t.valid_votes, 0) as votes
      from public.submissions s
      join public.campaign_weeks w on w.id = s.campaign_week_id
      join public.campaign_participants cp on cp.id = s.campaign_participant_id and cp.status = 'active'
      left join public.participant_week_tallies t
        on t.campaign_week_id = s.campaign_week_id and t.campaign_participant_id = s.campaign_participant_id
     where s.campaign_id = p_campaign and s.status = 'approved' and s.deleted_at is null
  ), totals as (
    select campaign_participant_id, sum(votes)::integer as votes,
           jsonb_agg(jsonb_build_object('week_number', week_number, 'votes', votes) order by week_number) as weekly
      from eligible group by campaign_participant_id
  )
  select campaign_participant_id, votes, weekly, (rank() over (order by votes desc))::integer
    from totals;
$$;

revoke execute on function public.compute_week_ranking(uuid) from public, anon, authenticated;
revoke execute on function public.compute_overall_ranking(uuid) from public, anon, authenticated;

-- ── Snapshots (for movement arrows) ────────────────────────────────────────
create or replace function public.take_leaderboard_snapshots(p_campaign uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  w record;
  v_n integer := 0;
  v_rows integer;
begin
  for w in
    select id from public.campaign_weeks where campaign_id = p_campaign and status in ('voting', 'closed')
  loop
    insert into public.leaderboard_snapshots (campaign_id, campaign_week_id, campaign_participant_id, rank_position, votes)
    select p_campaign, w.id, r.campaign_participant_id, r.rank_position, r.votes from public.compute_week_ranking(w.id) r;
    get diagnostics v_rows = row_count;
    v_n := v_n + v_rows;
  end loop;
  insert into public.leaderboard_snapshots (campaign_id, campaign_week_id, campaign_participant_id, rank_position, votes)
  select p_campaign, null, r.campaign_participant_id, r.rank_position, r.votes from public.compute_overall_ranking(p_campaign) r;
  get diagnostics v_rows = row_count;
  return v_n + v_rows;
end;
$$;
revoke execute on function public.take_leaderboard_snapshots(uuid) from public, anon, authenticated;

-- Latest snapshot rank_position at least ~1 hour old (null when none yet).
create or replace function public.previous_position(p_campaign uuid, p_week uuid, p_cp uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select ls.rank_position from public.leaderboard_snapshots ls
   where ls.campaign_id = p_campaign
     and ls.campaign_week_id is not distinct from p_week
     and ls.campaign_participant_id = p_cp
     and ls.taken_at <= now() - interval '50 minutes'
   order by ls.taken_at desc
   limit 1;
$$;
revoke execute on function public.previous_position(uuid, uuid, uuid) from public, anon, authenticated;

-- ── Public leaderboards ────────────────────────────────────────────────────
create or replace function public.week_leaderboard(p_week uuid)
returns table (
  rank_position integer,
  previous_rank integer,
  participant_number text,
  full_name text,
  avatar_path text,
  submission_id uuid,
  submission_title text,
  cover_media_id uuid,
  votes integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.rank_position,
         public.previous_position(c.id, p_week, r.campaign_participant_id),
         pa.participant_number, pr.full_name, pr.avatar_path,
         r.submission_id, s.title,
         (select m.id from public.submission_media m where m.submission_id = r.submission_id order by m.sort_order limit 1),
         case when public.can_see_vote_totals(c.id) then r.votes end
    from public.campaign_weeks w
    join public.campaigns c on c.id = w.campaign_id
    cross join lateral public.compute_week_ranking(w.id) r
    join public.campaign_participants cp on cp.id = r.campaign_participant_id
    join public.participants pa on pa.id = cp.participant_id
    join public.profiles pr on pr.id = pa.user_id
    join public.submissions s on s.id = r.submission_id
   where w.id = p_week
     and w.status <> 'draft'
     and c.deleted_at is null
     and (public.campaign_is_public(c.status) or (auth.uid() is not null and public.is_campaign_staff(c.id)))
   order by r.rank_position, pa.participant_number;
$$;

create or replace function public.overall_leaderboard(p_campaign uuid)
returns table (
  rank_position integer,
  previous_rank integer,
  participant_number text,
  full_name text,
  avatar_path text,
  votes integer,
  weekly jsonb,
  weeks_entered integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.rank_position,
         public.previous_position(c.id, null, r.campaign_participant_id),
         pa.participant_number, pr.full_name, pr.avatar_path,
         case when public.can_see_vote_totals(c.id) then r.votes end,
         case when public.can_see_vote_totals(c.id) then r.weekly
              else (select jsonb_agg(e - 'votes') from jsonb_array_elements(r.weekly) e) end,
         jsonb_array_length(r.weekly)
    from public.campaigns c
    cross join lateral public.compute_overall_ranking(c.id) r
    join public.campaign_participants cp on cp.id = r.campaign_participant_id
    join public.participants pa on pa.id = cp.participant_id
    join public.profiles pr on pr.id = pa.user_id
   where c.id = p_campaign
     and c.deleted_at is null
     and (public.campaign_is_public(c.status) or (auth.uid() is not null and public.is_campaign_staff(c.id)))
   order by r.rank_position, pa.participant_number;
$$;

grant execute on function public.week_leaderboard(uuid) to anon, authenticated;
grant execute on function public.overall_leaderboard(uuid) to anon, authenticated;
grant execute on function public.can_see_vote_totals(uuid) to anon, authenticated;

-- ── Scheduler: hourly snapshots while voting runs, plus nightly tally check ─
create or replace function public.run_scheduler()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_total integer := 0;
begin
  for v_id in
    select id from public.campaigns
     where deleted_at is null and status in ('published', 'upcoming', 'active', 'completed')
       and (status <> 'completed' or exists (
             select 1 from public.campaign_weeks w where w.campaign_id = campaigns.id and w.status not in ('draft', 'closed')))
  loop
    v_total := v_total + public.apply_campaign_schedule(v_id);
  end loop;

  -- Hourly ranking snapshots for campaigns with voting activity (drives ▲/▼ movement).
  for v_id in
    select c.id from public.campaigns c
     where c.deleted_at is null and c.status in ('active', 'completed')
       and exists (select 1 from public.campaign_weeks w where w.campaign_id = c.id and w.status in ('voting', 'closed'))
       and not exists (select 1 from public.leaderboard_snapshots ls
                        where ls.campaign_id = c.id and ls.taken_at > now() - interval '55 minutes')
       and (c.status = 'active' or not exists (
             select 1 from public.scheduler_events e where e.dedupe_key = 'final_snapshot:' || c.id))
  loop
    perform public.take_leaderboard_snapshots(v_id);
    if (select status from public.campaigns where id = v_id) = 'completed' then
      insert into public.scheduler_events (dedupe_key) values ('final_snapshot:' || v_id) on conflict do nothing;
      perform public.notify_campaign(v_id, 'participants', 'final_leaderboard',
        'Final results: ' || (select title from public.campaigns where id = v_id),
        'The final leaderboard is published. See where you finished!',
        '/campaigns/' || (select slug from public.campaigns where id = v_id) || '/leaderboard',
        'final_leaderboard:' || v_id);
    end if;
  end loop;

  perform public.detect_suspicious_votes();
  delete from public.rate_limit_hits where window_start < now() - interval '2 days';
  delete from public.leaderboard_snapshots where taken_at < now() - interval '30 days'
    and campaign_id in (select id from public.campaigns where status = 'active');

  -- Nightly consistency check of tallies (03:00 UTC window).
  if extract(hour from now() at time zone 'UTC') = 3 and extract(minute from now() at time zone 'UTC') < 5 then
    perform public.reconcile_tallies(null);
  end if;
  return v_total;
end;
$$;
