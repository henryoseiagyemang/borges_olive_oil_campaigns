-- ════════════════════════════════════════════════════════════════════════════
-- Phase 6 · Voting engine (anonymous, device-based)
--
-- Voters don't sign up. The app's /api/votes route verifies Cloudflare
-- Turnstile, reads a signed device cookie, hashes IP / network / user agent
-- with a server-side salt, and calls cast_vote() with the service role.
-- cast_vote() validates everything in ONE transaction, never trusts client
-- totals, audits every attempt and returns a reason code instead of raising
-- (so rejected attempts are still logged).
--
-- Totals live in participant_week_tallies, maintained only by a trigger on
-- votes; no API role can write them.
-- ════════════════════════════════════════════════════════════════════════════

create type public.vote_status as enum ('valid', 'invalidated');

-- ── votes ──────────────────────────────────────────────────────────────────
create table public.votes (
  id                       uuid primary key default gen_random_uuid(),
  campaign_id              uuid not null references public.campaigns (id) on delete cascade,
  campaign_week_id         uuid not null references public.campaign_weeks (id) on delete cascade,
  campaign_participant_id  uuid not null references public.campaign_participants (id) on delete cascade,
  submission_id            uuid not null references public.submissions (id) on delete cascade,
  voter_key                text not null check (voter_key ~ '^(u|d):[0-9a-f-]{20,80}$'),
  voter_user_id            uuid references public.profiles (id) on delete set null,
  status                   public.vote_status not null default 'valid',
  dedupe_key               text not null,
  ip_hash                  text,
  ip_net_hash              text,
  user_agent_hash          text,
  suspicious_flags         text[] not null default '{}',
  invalidated_by           uuid references public.profiles (id) on delete set null,
  invalidated_at           timestamptz,
  invalidated_reason       text,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  constraint votes_invalidation_chk check (
    status = 'valid' or (invalidated_at is not null and invalidated_reason is not null))
);

create unique index votes_dedupe_valid_uq on public.votes (dedupe_key) where status = 'valid';
create index votes_tally_idx on public.votes (campaign_week_id, campaign_participant_id) where status = 'valid';
create index votes_voter_idx on public.votes (voter_key, campaign_week_id);
create index votes_ip_cap_idx on public.votes (ip_hash, campaign_week_id, campaign_participant_id) where status = 'valid';
create index votes_net_idx on public.votes (ip_net_hash, created_at desc);
create index votes_campaign_time_idx on public.votes (campaign_id, created_at desc);
create index votes_flagged_idx on public.votes (campaign_id) where cardinality(suspicious_flags) > 0;

create trigger votes_set_updated_at
  before update on public.votes
  for each row execute function public.set_updated_at();

-- ── vote_audit_logs (append-only) ──────────────────────────────────────────
create table public.vote_audit_logs (
  id             uuid primary key default gen_random_uuid(),
  vote_id        uuid references public.votes (id) on delete set null,
  campaign_id    uuid references public.campaigns (id) on delete cascade,
  submission_id  uuid references public.submissions (id) on delete set null,
  voter_key      text,
  ip_hash        text,
  actor_id       uuid references public.profiles (id) on delete set null,
  action         text not null check (action in ('cast', 'rejected', 'invalidated', 'restored')),
  reason_code    text not null,
  metadata       jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now()
);
create index vote_audit_campaign_idx on public.vote_audit_logs (campaign_id, created_at desc);
create index vote_audit_rejections_idx on public.vote_audit_logs (campaign_id, reason_code) where action = 'rejected';

-- ── rate_limit_hits (internal) ─────────────────────────────────────────────
create table public.rate_limit_hits (
  bucket_key    text not null,
  window_start  timestamptz not null,
  hits          integer not null default 0,
  primary key (bucket_key, window_start)
);

-- ── participant_week_tallies (derived, read-only) ──────────────────────────
create table public.participant_week_tallies (
  campaign_week_id         uuid not null references public.campaign_weeks (id) on delete cascade,
  campaign_participant_id  uuid not null references public.campaign_participants (id) on delete cascade,
  campaign_id              uuid not null references public.campaigns (id) on delete cascade,
  valid_votes              integer not null default 0 check (valid_votes >= 0),
  updated_at               timestamptz not null default now(),
  primary key (campaign_week_id, campaign_participant_id)
);
create index tallies_campaign_idx on public.participant_week_tallies (campaign_id, valid_votes desc);

create or replace function public.apply_vote_tally()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_delta integer := 0;
  r public.votes := coalesce(new, old);
begin
  if tg_op = 'INSERT' and new.status = 'valid' then
    v_delta := 1;
  elsif tg_op = 'DELETE' and old.status = 'valid' then
    v_delta := -1;
  elsif tg_op = 'UPDATE' and old.status is distinct from new.status then
    v_delta := case when new.status = 'valid' then 1 else -1 end;
  end if;
  if v_delta = 0 then
    return null;
  end if;

  insert into public.participant_week_tallies (campaign_week_id, campaign_participant_id, campaign_id, valid_votes)
  values (r.campaign_week_id, r.campaign_participant_id, r.campaign_id, greatest(v_delta, 0))
  on conflict (campaign_week_id, campaign_participant_id)
    do update set valid_votes = greatest(public.participant_week_tallies.valid_votes + v_delta, 0),
                  updated_at = now();
  return null;
end;
$$;

create trigger votes_apply_tally
  after insert or update of status or delete on public.votes
  for each row execute function public.apply_vote_tally();

-- Rebuilds tallies from votes (nightly check / on demand). Returns rows corrected.
create or replace function public.reconcile_tallies(p_campaign uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fixed integer;
begin
  with truth as (
    select v.campaign_week_id, v.campaign_participant_id, v.campaign_id, count(*)::integer as n
      from public.votes v
     where v.status = 'valid' and (p_campaign is null or v.campaign_id = p_campaign)
     group by 1, 2, 3
  ), upserted as (
    insert into public.participant_week_tallies (campaign_week_id, campaign_participant_id, campaign_id, valid_votes)
    select campaign_week_id, campaign_participant_id, campaign_id, n from truth
    on conflict (campaign_week_id, campaign_participant_id)
      do update set valid_votes = excluded.valid_votes, updated_at = now()
      where public.participant_week_tallies.valid_votes <> excluded.valid_votes
    returning 1
  ), zeroed as (
    update public.participant_week_tallies t set valid_votes = 0, updated_at = now()
     where (p_campaign is null or t.campaign_id = p_campaign) and t.valid_votes <> 0
       and not exists (select 1 from truth where truth.campaign_week_id = t.campaign_week_id
                                             and truth.campaign_participant_id = t.campaign_participant_id)
    returning 1
  )
  select (select count(*) from upserted) + (select count(*) from zeroed) into v_fixed;
  if v_fixed > 0 then
    perform public.write_audit('tallies.reconciled', 'campaign', p_campaign, p_campaign, jsonb_build_object('rows', v_fixed));
  end if;
  return v_fixed;
end;
$$;

-- ════════════════════════════════════════════════════════════════════════════
-- Rate limiting (fixed windows)
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.hit_rate_limit(p_bucket text, p_window interval, p_limit integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_start timestamptz := to_timestamp(floor(extract(epoch from now()) / extract(epoch from p_window)) * extract(epoch from p_window));
  v_hits integer;
begin
  insert into public.rate_limit_hits (bucket_key, window_start, hits) values (p_bucket, v_start, 1)
  on conflict (bucket_key, window_start) do update set hits = public.rate_limit_hits.hits + 1
  returning hits into v_hits;
  return v_hits <= p_limit; -- true = allowed
end;
$$;

-- ════════════════════════════════════════════════════════════════════════════
-- cast_vote: the voting engine (service role only)
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.cast_vote(
  p_voter_key text,
  p_voter_user uuid,
  p_submission uuid,
  p_ip_hash text,
  p_ip_net_hash text,
  p_ua_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.submissions;
  w public.campaign_weeks;
  c public.campaigns;
  cs public.campaign_settings;
  v_rules jsonb;
  v_strategy text;
  v_code text;
  v_dedupe text;
  v_vote uuid;
  v_count integer;
  v_voter_participation public.campaign_participants;
  v_total integer;
begin
  -- Load and lock the target.
  select * into s from public.submissions where id = p_submission for share;
  if not found or not public.submission_is_public(p_submission) then
    v_code := 'submission_not_eligible';
  end if;

  if v_code is null then
    select * into w from public.campaign_weeks where id = s.campaign_week_id;
    select * into c from public.campaigns where id = s.campaign_id;
    select * into cs from public.campaign_settings where campaign_id = s.campaign_id;
    v_rules := cs.voting_rules;
    v_strategy := v_rules ->> 'strategy';

    if c.status <> 'active' then
      v_code := 'campaign_not_active';
    elsif w.status <> 'voting' or now() < w.voting_opens_at or now() >= w.voting_closes_at then
      v_code := 'voting_closed';
    elsif p_voter_key is null or p_voter_key !~ '^(u|d):[0-9a-f-]{20,80}$' then
      v_code := 'invalid_device';
    end if;
  end if;

  -- Signed-in voters: account status, self-votes, participant voting rule.
  if v_code is null and p_voter_user is not null then
    if not public.is_active_user(p_voter_user) then
      v_code := 'voter_suspended';
    else
      select cp.* into v_voter_participation
        from public.campaign_participants cp
        join public.participants pa on pa.id = cp.participant_id
       where cp.campaign_id = s.campaign_id and pa.user_id = p_voter_user;
      if found then
        if v_voter_participation.id = s.campaign_participant_id then
          v_code := 'self_vote';
        elsif v_voter_participation.status = 'active' and not cs.participants_can_vote then
          v_code := 'participants_cannot_vote';
        end if;
      end if;
    end if;
  end if;

  -- Rate limits: per device/user per minute, per IP and per network per hour.
  if v_code is null and not public.hit_rate_limit(
       'voter:' || p_voter_key, interval '1 minute', coalesce((v_rules ->> 'rate_limit_per_minute')::integer, 20)) then
    v_code := 'rate_limited';
  end if;
  if v_code is null and p_ip_hash is not null
     and not public.hit_rate_limit('ip:' || p_ip_hash, interval '1 hour', cs.ip_votes_per_hour) then
    v_code := 'rate_limited';
  end if;
  if v_code is null and p_ip_net_hash is not null
     and not public.hit_rate_limit('net:' || p_ip_net_hash, interval '1 hour', cs.ip_votes_per_hour * 5) then
    v_code := 'rate_limited';
  end if;

  if v_code is null then
    -- Serialise this voter within this week so strategy checks are race-free.
    perform pg_advisory_xact_lock(hashtextextended(p_voter_key || ':' || s.campaign_week_id, 0));

    -- Shared-connection cap: votes from one IP for one participant per week.
    if p_ip_hash is not null then
      select count(*) into v_count from public.votes
       where ip_hash = p_ip_hash and campaign_week_id = s.campaign_week_id
         and campaign_participant_id = s.campaign_participant_id and status = 'valid';
      if v_count >= cs.ip_votes_per_participant_week then
        v_code := 'ip_cap';
      end if;
    end if;
  end if;

  if v_code is null then
    if v_strategy = 'once_per_week' then
      v_dedupe := 'opw:' || p_voter_key || ':' || s.campaign_week_id;
    elsif v_strategy = 'multiple' then
      select count(*) into v_count from public.votes
       where voter_key = p_voter_key and campaign_id = s.campaign_id and status = 'valid'
         and created_at >= date_trunc('day', now());
      if v_count >= coalesce((v_rules ->> 'daily_cap')::integer, 10) then
        v_code := 'daily_cap';
      end if;
      v_dedupe := 'mul:' || p_voter_key || ':' || s.campaign_week_id || ':' || s.campaign_participant_id || ':' || gen_random_uuid();
    else
      v_dedupe := 'ppw:' || p_voter_key || ':' || s.campaign_week_id || ':' || s.campaign_participant_id;
    end if;
  end if;

  if v_code is null then
    begin
      insert into public.votes (campaign_id, campaign_week_id, campaign_participant_id, submission_id, voter_key,
                                voter_user_id, dedupe_key, ip_hash, ip_net_hash, user_agent_hash)
      values (s.campaign_id, s.campaign_week_id, s.campaign_participant_id, s.id, p_voter_key,
              p_voter_user, v_dedupe, p_ip_hash, p_ip_net_hash, p_ua_hash)
      returning id into v_vote;
    exception when unique_violation then
      v_code := case when v_strategy = 'once_per_week' then 'already_voted_this_week' else 'duplicate' end;
    end;
  end if;

  if v_code is null then
    update public.campaign_settings set rules_locked_at = now()
     where campaign_id = s.campaign_id and rules_locked_at is null;
    select valid_votes into v_total from public.participant_week_tallies
     where campaign_week_id = s.campaign_week_id and campaign_participant_id = s.campaign_participant_id;
    insert into public.vote_audit_logs (vote_id, campaign_id, submission_id, voter_key, ip_hash, action, reason_code)
    values (v_vote, s.campaign_id, s.id, p_voter_key, p_ip_hash, 'cast', 'ok');
    return jsonb_build_object('ok', true, 'code', 'ok', 'vote_id', v_vote,
                              'votes', case when cs.public_vote_totals then v_total end);
  end if;

  insert into public.vote_audit_logs (campaign_id, submission_id, voter_key, ip_hash, action, reason_code)
  values (s.campaign_id, case when s.id is not null then s.id end, p_voter_key, p_ip_hash, 'rejected', v_code);
  return jsonb_build_object('ok', false, 'code', v_code);
end;
$$;

-- Which of these submissions has this device/user voted for (valid votes)?
create or replace function public.voter_state(p_voter_keys text[], p_submissions uuid[])
returns table (submission_id uuid, voted boolean, votes integer)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id,
         exists (select 1 from public.votes v
                  where v.submission_id = s.id and v.status = 'valid' and v.voter_key = any (p_voter_keys)),
         case when cs.public_vote_totals then coalesce(t.valid_votes, 0) end
    from public.submissions s
    join public.campaign_settings cs on cs.campaign_id = s.campaign_id
    left join public.participant_week_tallies t
      on t.campaign_week_id = s.campaign_week_id and t.campaign_participant_id = s.campaign_participant_id
   where s.id = any (p_submissions[1:200]) and public.submission_is_public(s.id);
$$;

revoke execute on function public.cast_vote(text, uuid, uuid, text, text, text) from public, anon, authenticated;
revoke execute on function public.voter_state(text[], uuid[]) from public, anon, authenticated;
revoke execute on function public.hit_rate_limit(text, interval, integer) from public, anon, authenticated;
revoke execute on function public.apply_vote_tally() from public, anon, authenticated;
revoke execute on function public.reconcile_tallies(uuid) from public, anon, authenticated;
grant execute on function public.cast_vote(text, uuid, uuid, text, text, text) to service_role;
grant execute on function public.voter_state(text[], uuid[]) to service_role;
grant execute on function public.reconcile_tallies(uuid) to service_role;

-- ════════════════════════════════════════════════════════════════════════════
-- Staff: invalidate / restore, suspicious activity
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.invalidate_votes(p_votes uuid[], p_reason text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
  v_count integer := 0;
begin
  if nullif(btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'A reason is required to invalidate votes' using errcode = '22023';
  end if;
  if cardinality(p_votes) > 1000 then
    raise exception 'Invalidate at most 1000 votes at a time' using errcode = '22023';
  end if;
  for v in select * from public.votes where id = any (p_votes) and status = 'valid' for update loop
    if not public.is_campaign_admin(v.campaign_id) then
      raise exception 'You are not an administrator of this campaign' using errcode = '42501';
    end if;
    update public.votes
       set status = 'invalidated', invalidated_by = auth.uid(), invalidated_at = now(), invalidated_reason = btrim(p_reason)
     where id = v.id;
    insert into public.vote_audit_logs (vote_id, campaign_id, submission_id, voter_key, ip_hash, actor_id, action, reason_code, metadata)
    values (v.id, v.campaign_id, v.submission_id, v.voter_key, v.ip_hash, auth.uid(), 'invalidated', 'staff',
            jsonb_build_object('reason', btrim(p_reason)));
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

create or replace function public.restore_vote(p_vote uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.votes;
begin
  select * into v from public.votes where id = p_vote for update;
  if not found then
    raise exception 'Vote not found' using errcode = 'P0002';
  end if;
  if not public.is_campaign_admin(v.campaign_id) then
    raise exception 'You are not an administrator of this campaign' using errcode = '42501';
  end if;
  if v.status = 'valid' then
    raise exception 'This vote is already valid' using errcode = 'P0001';
  end if;
  begin
    update public.votes
       set status = 'valid', invalidated_by = null, invalidated_at = null, invalidated_reason = null
     where id = v.id;
  exception when unique_violation then
    raise exception 'This voter already has a valid vote for that entry, so this one can''t be restored'
      using errcode = 'P0001';
  end;
  insert into public.vote_audit_logs (vote_id, campaign_id, submission_id, voter_key, ip_hash, actor_id, action, reason_code)
  values (v.id, v.campaign_id, v.submission_id, v.voter_key, v.ip_hash, auth.uid(), 'restored', 'staff');
end;
$$;

-- Flags recent patterns for staff review. Never invalidates on its own.
create or replace function public.detect_suspicious_votes(p_since interval default interval '2 hours')
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_flagged integer := 0;
  v_n integer;
begin
  -- Many votes from one IP within 10 minutes (across entries).
  with burst as (
    select ip_hash, date_trunc('minute', created_at) - make_interval(mins => extract(minute from created_at)::integer % 10) as bucket
      from public.votes
     where status = 'valid' and ip_hash is not null and created_at > now() - p_since
     group by 1, 2 having count(*) >= 30
  )
  update public.votes v set suspicious_flags = array_append(v.suspicious_flags, 'ip_burst')
    from burst b
   where v.ip_hash = b.ip_hash
     and date_trunc('minute', v.created_at) - make_interval(mins => extract(minute from v.created_at)::integer % 10) = b.bucket
     and not ('ip_burst' = any (v.suspicious_flags));
  get diagnostics v_n = row_count; v_flagged := v_flagged + v_n;

  -- Many different devices on one network within an hour.
  with crowded as (
    select ip_net_hash from public.votes
     where status = 'valid' and ip_net_hash is not null and created_at > now() - interval '1 hour'
     group by 1 having count(distinct voter_key) >= 15
  )
  update public.votes v set suspicious_flags = array_append(v.suspicious_flags, 'many_devices_one_network')
    from crowded c
   where v.ip_net_hash = c.ip_net_hash and v.created_at > now() - interval '1 hour'
     and not ('many_devices_one_network' = any (v.suspicious_flags));
  get diagnostics v_n = row_count; v_flagged := v_flagged + v_n;

  -- One participant receiving a sudden burst (≥ 50 votes in 10 minutes).
  with surge as (
    select campaign_participant_id, campaign_week_id,
           date_trunc('minute', created_at) - make_interval(mins => extract(minute from created_at)::integer % 10) as bucket
      from public.votes
     where status = 'valid' and created_at > now() - p_since
     group by 1, 2, 3 having count(*) >= 50
  )
  update public.votes v set suspicious_flags = array_append(v.suspicious_flags, 'participant_burst')
    from surge s
   where v.campaign_participant_id = s.campaign_participant_id and v.campaign_week_id = s.campaign_week_id
     and date_trunc('minute', v.created_at) - make_interval(mins => extract(minute from v.created_at)::integer % 10) = s.bucket
     and not ('participant_burst' = any (v.suspicious_flags));
  get diagnostics v_n = row_count; v_flagged := v_flagged + v_n;

  -- Same browser fingerprint + IP voting for the same participant from several "devices".
  with repeat as (
    select user_agent_hash, ip_hash, campaign_participant_id, campaign_week_id
      from public.votes
     where status = 'valid' and user_agent_hash is not null and ip_hash is not null and created_at > now() - p_since
     group by 1, 2, 3, 4 having count(distinct voter_key) >= 3
  )
  update public.votes v set suspicious_flags = array_append(v.suspicious_flags, 'repeat_fingerprint')
    from repeat r
   where v.user_agent_hash = r.user_agent_hash and v.ip_hash = r.ip_hash
     and v.campaign_participant_id = r.campaign_participant_id and v.campaign_week_id = r.campaign_week_id
     and not ('repeat_fingerprint' = any (v.suspicious_flags));
  get diagnostics v_n = row_count; v_flagged := v_flagged + v_n;

  return v_flagged;
end;
$$;

-- Vote statistics for staff dashboards.
create or replace function public.campaign_vote_stats(p_campaign uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.is_campaign_staff(p_campaign) then jsonb_build_object(
    'valid', (select count(*) from public.votes where campaign_id = p_campaign and status = 'valid'),
    'invalidated', (select count(*) from public.votes where campaign_id = p_campaign and status = 'invalidated'),
    'flagged', (select count(*) from public.votes where campaign_id = p_campaign and status = 'valid' and cardinality(suspicious_flags) > 0),
    'rejected_24h', (select count(*) from public.vote_audit_logs where campaign_id = p_campaign and action = 'rejected' and created_at > now() - interval '24 hours'),
    'rejections_by_reason', coalesce((
      select jsonb_object_agg(reason_code, n) from (
        select reason_code, count(*) as n from public.vote_audit_logs
         where campaign_id = p_campaign and action = 'rejected' and created_at > now() - interval '7 days'
         group by 1) r), '{}'::jsonb),
    'unique_devices', (select count(distinct voter_key) from public.votes where campaign_id = p_campaign and status = 'valid')
  ) end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.invalidate_votes(uuid[], text)',
    'public.restore_vote(uuid)',
    'public.campaign_vote_stats(uuid)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;
revoke execute on function public.detect_suspicious_votes(interval) from public, anon, authenticated;

-- Scheduler: also flag suspicious votes and prune old rate-limit windows.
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

  perform public.detect_suspicious_votes();
  delete from public.rate_limit_hits where window_start < now() - interval '2 days';
  return v_total;
end;
$$;

-- ════════════════════════════════════════════════════════════════════════════
-- Row Level Security
-- ════════════════════════════════════════════════════════════════════════════

alter table public.votes                    enable row level security;
alter table public.vote_audit_logs          enable row level security;
alter table public.rate_limit_hits          enable row level security;
alter table public.participant_week_tallies enable row level security;

create policy votes_select_staff on public.votes
  for select to authenticated
  using ((select public.is_campaign_staff(campaign_id)));
create policy vote_audit_select_staff on public.vote_audit_logs
  for select to authenticated
  using ((select public.is_campaign_staff(campaign_id)));
-- Tallies: public only when the campaign shows totals; staff always.
create policy tallies_select_public on public.participant_week_tallies
  for select to anon, authenticated
  using (exists (select 1 from public.campaign_settings cs join public.campaigns c on c.id = cs.campaign_id
                  where cs.campaign_id = participant_week_tallies.campaign_id and cs.public_vote_totals
                    and c.deleted_at is null and public.campaign_is_public(c.status)));
create policy tallies_select_staff on public.participant_week_tallies
  for select to authenticated
  using ((select public.is_campaign_staff(campaign_id)));

revoke insert, update, delete on public.votes, public.vote_audit_logs, public.rate_limit_hits,
                                 public.participant_week_tallies from anon, authenticated;
revoke all on public.votes, public.vote_audit_logs, public.rate_limit_hits from anon;
revoke select on public.rate_limit_hits from authenticated;

-- Live leaderboards (Phase 7) subscribe to tally changes.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.participant_week_tallies;
  end if;
end;
$$;
