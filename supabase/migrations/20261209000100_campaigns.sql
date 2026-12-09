-- ════════════════════════════════════════════════════════════════════════════
-- Phase 2 · Campaigns & weekly themes
-- campaigns, campaign_admins (staff), campaign_settings, campaign_weeks,
-- campaign-scoped authorisation helpers, status machines, scheduler,
-- campaign-assets storage bucket.
--
-- Schedule model: a week's status is DERIVED from its timestamps
-- (submission_opens_at → submission_deadline → voting_opens_at → voting_closes_at)
-- and only ever moves forward. Manual admin actions ("close submissions now")
-- move the relevant timestamp to now(), so the scheduler and manual actions
-- never disagree. Campaign start/end/duration are derived from its weeks.
-- ════════════════════════════════════════════════════════════════════════════

-- ── Enums ──────────────────────────────────────────────────────────────────
create type public.campaign_role as enum ('campaign_admin', 'moderator');
create type public.campaign_status as enum
  ('draft', 'published', 'upcoming', 'active', 'paused', 'completed', 'archived', 'cancelled');
create type public.week_status as enum
  ('draft', 'scheduled', 'open', 'submissions_closed', 'voting', 'closed');
create type public.media_kind as enum ('image', 'video');

-- ── Pure helpers ───────────────────────────────────────────────────────────
create or replace function public.try_uuid(p text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return p::uuid;
exception when others then
  return null;
end;
$$;

create or replace function public.is_valid_voting_rules(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p) = 'object'
     and (p ->> 'strategy') in ('per_participant_per_week', 'once_per_week', 'multiple')
     and (p -> 'daily_cap' is null
          or (jsonb_typeof(p -> 'daily_cap') = 'number' and (p ->> 'daily_cap')::numeric between 1 and 1000))
     and ((p ->> 'strategy') <> 'multiple' or p -> 'daily_cap' is not null)
     and (p -> 'rate_limit_per_minute' is null
          or (jsonb_typeof(p -> 'rate_limit_per_minute') = 'number'
              and (p ->> 'rate_limit_per_minute')::numeric between 1 and 600));
$$;

-- Statuses a visitor may see. Drafts and cancelled campaigns stay private.
create or replace function public.campaign_is_public(p_status public.campaign_status)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_status in ('published', 'upcoming', 'active', 'paused', 'completed', 'archived');
$$;

create or replace function public.week_status_rank(p public.week_status)
returns smallint
language sql
immutable
set search_path = ''
as $$
  select case p
    when 'draft' then 0 when 'scheduled' then 1 when 'open' then 2
    when 'submissions_closed' then 3 when 'voting' then 4 when 'closed' then 5 end::smallint;
$$;

-- ── campaigns ──────────────────────────────────────────────────────────────
create table public.campaigns (
  id                      uuid primary key default gen_random_uuid(),
  title                   text not null check (char_length(btrim(title)) between 3 and 150),
  slug                    extensions.citext not null unique
                            check (slug::text ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug::text) <= 80),
  description             text not null default '' check (char_length(description) <= 5000),
  topic                   text not null check (char_length(btrim(topic)) between 2 and 200),
  objective               text check (objective is null or char_length(objective) <= 2000),
  banner_path             text,
  thumbnail_path          text,
  -- Derived from campaign_weeks (min start / max end / count); see sync_campaign_schedule().
  start_date              timestamptz not null,
  end_date                timestamptz not null,
  duration_weeks          smallint not null check (duration_weeks between 1 and 52),
  status                  public.campaign_status not null default 'draft',
  paused_from_status      public.campaign_status,
  registration_opens_at   timestamptz not null,
  registration_closes_at  timestamptz not null,
  terms                   text not null default '' check (char_length(terms) <= 20000),
  timezone                text not null default 'UTC',
  published_at            timestamptz,
  cancelled_reason        text,
  created_by              uuid not null references public.profiles (id),
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  deleted_at              timestamptz,
  constraint campaigns_dates_chk check (end_date > start_date),
  constraint campaigns_registration_chk check (registration_closes_at > registration_opens_at),
  constraint campaigns_registration_end_chk check (registration_closes_at <= end_date),
  constraint campaigns_cancel_reason_chk check (status <> 'cancelled' or cancelled_reason is not null)
);

create index campaigns_status_idx on public.campaigns (status) where deleted_at is null;
create index campaigns_start_idx on public.campaigns (start_date);

create trigger campaigns_set_updated_at
  before update on public.campaigns
  for each row execute function public.set_updated_at();

alter table public.audit_logs
  add constraint audit_logs_campaign_fk foreign key (campaign_id) references public.campaigns (id) on delete set null;

-- ── campaign_admins (campaign-scoped staff) ────────────────────────────────
create table public.campaign_admins (
  id           uuid primary key default gen_random_uuid(),
  campaign_id  uuid not null references public.campaigns (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  role         public.campaign_role not null,
  permissions  jsonb not null default '{}'::jsonb check (jsonb_typeof(permissions) = 'object'),
  assigned_by  uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (campaign_id, user_id)
);

create index campaign_admins_user_idx on public.campaign_admins (user_id);

create trigger campaign_admins_set_updated_at
  before update on public.campaign_admins
  for each row execute function public.set_updated_at();

-- ── campaign_settings (1:1) ────────────────────────────────────────────────
create table public.campaign_settings (
  campaign_id                     uuid primary key references public.campaigns (id) on delete cascade,
  voting_rules                    jsonb not null
                                    default '{"strategy":"per_participant_per_week","rate_limit_per_minute":20}'::jsonb
                                    check (public.is_valid_voting_rules(voting_rules)),
  public_vote_totals              boolean not null default true,
  voter_verification              text not null default 'device' check (voter_verification in ('device')),
  participants_can_vote           boolean not null default true,
  ip_votes_per_participant_week   smallint not null default 5 check (ip_votes_per_participant_week between 1 and 1000),
  ip_votes_per_hour               smallint not null default 60 check (ip_votes_per_hour between 1 and 10000),
  default_allowed_media           public.media_kind[] not null default '{image,video}'
                                    check (cardinality(default_allowed_media) > 0),
  default_max_images              smallint not null default 5 check (default_max_images between 0 and 50),
  default_max_videos              smallint not null default 1 check (default_max_videos between 0 and 20),
  default_max_file_size_mb        integer not null default 50 check (default_max_file_size_mb between 1 and 2048),
  rules_locked_at                 timestamptz,
  created_at                      timestamptz not null default now(),
  updated_at                      timestamptz not null default now(),
  constraint campaign_settings_media_chk check (default_max_images + default_max_videos > 0)
);

create trigger campaign_settings_set_updated_at
  before update on public.campaign_settings
  for each row execute function public.set_updated_at();

-- ── campaign_weeks ─────────────────────────────────────────────────────────
create table public.campaign_weeks (
  id                    uuid primary key default gen_random_uuid(),
  campaign_id           uuid not null references public.campaigns (id) on delete cascade,
  week_number           smallint not null check (week_number >= 1),
  theme_title           text not null check (char_length(btrim(theme_title)) between 2 and 150),
  theme_description     text check (theme_description is null or char_length(theme_description) <= 2000),
  theme_instructions    text check (theme_instructions is null or char_length(theme_instructions) <= 10000),
  theme_image_path      text,
  week_start            timestamptz not null,
  week_end              timestamptz not null,
  submission_opens_at   timestamptz not null,
  submission_deadline   timestamptz not null,
  voting_opens_at       timestamptz not null,
  voting_closes_at      timestamptz not null,
  allowed_media         public.media_kind[] not null check (cardinality(allowed_media) > 0),
  max_images            smallint not null check (max_images between 0 and 50),
  max_videos            smallint not null check (max_videos between 0 and 20),
  max_file_size_mb      integer not null check (max_file_size_mb between 1 and 2048),
  status                public.week_status not null default 'draft',
  published_at          timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint campaign_weeks_number_uq unique (campaign_id, week_number) deferrable initially deferred,
  constraint campaign_weeks_span_chk check (week_end > week_start),
  constraint campaign_weeks_submission_chk check (submission_deadline > submission_opens_at),
  constraint campaign_weeks_voting_chk check (voting_closes_at > voting_opens_at),
  constraint campaign_weeks_voting_after_chk check (voting_opens_at >= submission_opens_at),
  constraint campaign_weeks_media_chk check (max_images + max_videos > 0)
);

create index campaign_weeks_campaign_idx on public.campaign_weeks (campaign_id, week_number);
create index campaign_weeks_status_idx on public.campaign_weeks (status);
create index campaign_weeks_voting_idx on public.campaign_weeks (voting_opens_at, voting_closes_at);

create trigger campaign_weeks_set_updated_at
  before update on public.campaign_weeks
  for each row execute function public.set_updated_at();

-- Keeps campaigns.start_date / end_date / duration_weeks in step with the weeks.
create or replace function public.recompute_campaign_schedule(p_campaign uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_start timestamptz;
  v_end timestamptz;
  v_count integer;
begin
  select min(w.week_start), max(greatest(w.week_end, w.voting_closes_at)), count(*)
    into v_start, v_end, v_count
    from public.campaign_weeks w
   where w.campaign_id = p_campaign;

  if v_count = 0 then
    return; -- the last week cannot be deleted (see delete_campaign_week)
  end if;

  begin
    update public.campaigns c
       set start_date = v_start, end_date = v_end, duration_weeks = v_count
     where c.id = p_campaign
       and (c.start_date, c.end_date, c.duration_weeks) is distinct from (v_start, v_end, v_count::smallint);
  exception when check_violation then
    raise exception 'The weeks would end before registration closes. Move the registration close date earlier first'
      using errcode = 'P0001';
  end;
end;
$$;
revoke execute on function public.recompute_campaign_schedule(uuid) from public, anon, authenticated;

create or replace function public.sync_campaign_schedule()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Bulk operations (create / reschedule) set this flag and recompute once at the end.
  if coalesce(current_setting('borges.defer_schedule_sync', true), '') = 'on' then
    return null;
  end if;
  perform public.recompute_campaign_schedule(coalesce(new.campaign_id, old.campaign_id));
  return null;
end;
$$;

create trigger campaign_weeks_sync_schedule
  after insert or update of week_start, week_end, voting_closes_at or delete on public.campaign_weeks
  for each row execute function public.sync_campaign_schedule();

-- ════════════════════════════════════════════════════════════════════════════
-- Campaign-scoped authorisation helpers
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.has_campaign_role(
  p_campaign uuid,
  p_roles public.campaign_role[] default '{campaign_admin,moderator}',
  p_user uuid default auth.uid()
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_super_admin(p_user)
      or exists (
        select 1
          from public.campaign_admins ca
          join public.profiles p on p.id = ca.user_id
         where ca.campaign_id = p_campaign
           and ca.user_id = p_user
           and ca.role = any (p_roles)
           and p.account_status = 'active'
           and p.deleted_at is null
      );
$$;

create or replace function public.is_campaign_admin(p_campaign uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_campaign_role(p_campaign, '{campaign_admin}');
$$;

create or replace function public.is_campaign_staff(p_campaign uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_campaign_role(p_campaign, '{campaign_admin,moderator}');
$$;

create or replace function public.can_edit_voting(p_campaign uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_campaign_role(p_campaign, '{campaign_admin}')
      or exists (
        select 1 from public.campaign_admins ca
          join public.profiles p on p.id = ca.user_id
         where ca.campaign_id = p_campaign and ca.user_id = auth.uid()
           and ca.role = 'moderator' and (ca.permissions ->> 'can_edit_voting') = 'true'
           and p.account_status = 'active'
      );
$$;

-- Redefined from the foundation migration: staff = super admin or any campaign assignment.
create or replace function public.is_staff(p_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_super_admin(p_user)
      or exists (
        select 1
          from public.campaign_admins ca
          join public.campaigns c on c.id = ca.campaign_id and c.deleted_at is null
          join public.profiles p on p.id = ca.user_id
         where ca.user_id = p_user and p.account_status = 'active' and p.deleted_at is null
      );
$$;

revoke execute on function public.has_campaign_role(uuid, public.campaign_role[], uuid) from public, anon;
revoke execute on function public.is_campaign_admin(uuid) from public, anon;
revoke execute on function public.is_campaign_staff(uuid) from public, anon;
revoke execute on function public.can_edit_voting(uuid) from public, anon;
grant execute on function public.has_campaign_role(uuid, public.campaign_role[], uuid) to authenticated, service_role;
grant execute on function public.is_campaign_admin(uuid) to authenticated, service_role;
grant execute on function public.is_campaign_staff(uuid) to authenticated, service_role;
grant execute on function public.can_edit_voting(uuid) to authenticated, service_role;

-- ════════════════════════════════════════════════════════════════════════════
-- Notification fan-out
-- ════════════════════════════════════════════════════════════════════════════

-- Audience 'everyone' = all active accounts; 'staff' = the campaign's staff + super admins.
-- (Phase 3 adds 'participants'.)
create or replace function public.notify_campaign(
  p_campaign uuid,
  p_audience text,
  p_type text,
  p_title text,
  p_body text,
  p_link text default null,
  p_dedupe_key text default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_count integer := 0;
begin
  if p_dedupe_key is not null then
    insert into public.scheduler_events (dedupe_key) values (p_dedupe_key) on conflict do nothing;
    if not found then
      return 0;
    end if;
  end if;

  for v_user in
    select p.id from public.profiles p
     where p.account_status = 'active' and p.deleted_at is null
       and (
         p_audience = 'everyone'
         or (p_audience = 'staff' and (
               exists (select 1 from public.campaign_admins ca where ca.campaign_id = p_campaign and ca.user_id = p.id)
               or exists (select 1 from public.user_roles r where r.user_id = p.id and r.role = 'super_admin')))
       )
  loop
    perform public.emit_notification(v_user, p_type, p_title, p_body, p_link,
                                     jsonb_build_object('campaign_id', p_campaign));
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke execute on function public.notify_campaign(uuid, text, text, text, text, text, text) from public, anon, authenticated;

-- ════════════════════════════════════════════════════════════════════════════
-- Schedule engine (idempotent, forward-only)
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.apply_campaign_schedule(p_campaign uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.campaigns;
  v_target public.campaign_status;
  v_changes integer := 0;
  w record;
  v_week_target public.week_status;
begin
  select * into c from public.campaigns where id = p_campaign and deleted_at is null for update;
  if not found then
    return 0;
  end if;

  -- Campaign: published → upcoming (registration opens) → active (start) → completed (end).
  if c.status in ('published', 'upcoming', 'active') then
    v_target := case
      when now() >= c.end_date then 'completed'
      when now() >= c.start_date then 'active'
      when now() >= c.registration_opens_at then 'upcoming'
      else 'published' end;

    if v_target <> c.status
       and array_position(array['published','upcoming','active','completed']::public.campaign_status[], v_target)
         > array_position(array['published','upcoming','active','completed']::public.campaign_status[], c.status) then
      update public.campaigns set status = v_target where id = c.id;
      v_changes := v_changes + 1;

      if v_target in ('upcoming', 'active') and now() < c.registration_closes_at then
        perform public.notify_campaign(c.id, 'everyone', 'registration_opened',
          'Registration is open: ' || c.title,
          'Join now to take part in the campaign.', '/campaigns/' || c.slug,
          'registration_opened:' || c.id);
      end if;
      if v_target = 'completed' then
        perform public.notify_campaign(c.id, 'staff', 'campaign_completed',
          c.title || ' has ended', 'The campaign is complete. Final results are ready to review.',
          '/admin/campaigns/' || c.id, 'campaign_completed:' || c.id);
      end if;
      c.status := v_target;
    end if;
  end if;

  -- Weeks advance only while the campaign is running (not draft/published/paused/cancelled).
  if c.status in ('upcoming', 'active', 'completed') then
    for w in
      select * from public.campaign_weeks
       where campaign_id = c.id and status not in ('draft', 'closed')
       for update
    loop
      v_week_target := case
        when now() >= w.voting_closes_at then 'closed'
        when now() >= w.voting_opens_at then 'voting'
        when now() >= w.submission_deadline then 'submissions_closed'
        when now() >= w.submission_opens_at then 'open'
        else 'scheduled' end;
      if public.week_status_rank(v_week_target) > public.week_status_rank(w.status) then
        update public.campaign_weeks set status = v_week_target where id = w.id;
        v_changes := v_changes + 1;
      end if;
    end loop;
  end if;

  return v_changes;
end;
$$;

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
       -- completed campaigns are included until all their weeks are closed
       and (status <> 'completed' or exists (
             select 1 from public.campaign_weeks w where w.campaign_id = campaigns.id and w.status not in ('draft', 'closed')))
  loop
    v_total := v_total + public.apply_campaign_schedule(v_id);
  end loop;
  return v_total;
end;
$$;

revoke execute on function public.apply_campaign_schedule(uuid) from public, anon, authenticated;
revoke execute on function public.run_scheduler() from public, anon, authenticated;
grant execute on function public.run_scheduler() to service_role;

-- ════════════════════════════════════════════════════════════════════════════
-- Campaign RPCs
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.create_campaign_with_weeks(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_start timestamptz := (p ->> 'start_date')::timestamptz;
  v_weeks integer := (p ->> 'duration_weeks')::integer;
  v_admin uuid := public.try_uuid(p ->> 'admin_user_id');
  v_settings public.campaign_settings;
  v_week_start timestamptz;
  i integer;
begin
  if not public.is_super_admin() then
    raise exception 'Only super administrators can create campaigns' using errcode = '42501';
  end if;
  if v_start is null or v_weeks is null or v_weeks not between 1 and 52 then
    raise exception 'A start date and a duration between 1 and 52 weeks are required' using errcode = '22023';
  end if;

  begin
    insert into public.campaigns (
      title, slug, description, topic, objective, start_date, end_date, duration_weeks,
      registration_opens_at, registration_closes_at, terms, timezone, created_by)
    values (
      btrim(p ->> 'title'), lower(btrim(p ->> 'slug')), coalesce(p ->> 'description', ''), btrim(p ->> 'topic'),
      nullif(btrim(coalesce(p ->> 'objective', '')), ''),
      v_start, v_start + make_interval(days => 7 * v_weeks), v_weeks,
      (p ->> 'registration_opens_at')::timestamptz, (p ->> 'registration_closes_at')::timestamptz,
      coalesce(p ->> 'terms', ''), coalesce(nullif(p ->> 'timezone', ''), 'UTC'), auth.uid())
    returning id into v_id;
  exception when unique_violation then
    raise exception 'The URL slug "%" is already used by another campaign', p ->> 'slug' using errcode = 'P0001';
  end;

  insert into public.campaign_settings (campaign_id) values (v_id) returning * into v_settings;

  -- Default windows per week: submissions days 1–5, voting days 5–7 (all editable).
  perform set_config('borges.defer_schedule_sync', 'on', true);
  for i in 1 .. v_weeks loop
    v_week_start := v_start + make_interval(days => 7 * (i - 1));
    insert into public.campaign_weeks (
      campaign_id, week_number, theme_title, week_start, week_end,
      submission_opens_at, submission_deadline, voting_opens_at, voting_closes_at,
      allowed_media, max_images, max_videos, max_file_size_mb)
    values (
      v_id, i, 'Week ' || i || ' theme', v_week_start, v_week_start + interval '7 days',
      v_week_start, v_week_start + interval '5 days', v_week_start + interval '5 days', v_week_start + interval '7 days',
      v_settings.default_allowed_media, v_settings.default_max_images, v_settings.default_max_videos,
      v_settings.default_max_file_size_mb);
  end loop;
  perform set_config('borges.defer_schedule_sync', 'off', true);
  perform public.recompute_campaign_schedule(v_id);

  if v_admin is not null then
    insert into public.campaign_admins (campaign_id, user_id, role, assigned_by)
    values (v_id, v_admin, 'campaign_admin', auth.uid());
  end if;

  perform public.write_audit('campaign.created', 'campaign', v_id, v_id,
                             jsonb_build_object('title', p ->> 'title', 'weeks', v_weeks));
  return v_id;
end;
$$;

create or replace function public.update_campaign(p_campaign uuid, p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.campaigns;
begin
  if not public.is_campaign_admin(p_campaign) then
    raise exception 'You are not an administrator of this campaign' using errcode = '42501';
  end if;
  select * into c from public.campaigns where id = p_campaign and deleted_at is null for update;
  if not found then
    raise exception 'Campaign not found' using errcode = 'P0002';
  end if;
  if c.status in ('archived', 'cancelled') then
    raise exception 'Archived or cancelled campaigns cannot be edited' using errcode = 'P0001';
  end if;
  if p ? 'slug' and lower(p ->> 'slug') <> c.slug::text and c.status <> 'draft' then
    raise exception 'The URL slug can only be changed while the campaign is a draft' using errcode = 'P0001';
  end if;

  begin
    update public.campaigns set
      title                  = case when p ? 'title' then btrim(p ->> 'title') else title end,
      slug                   = case when p ? 'slug' then lower(btrim(p ->> 'slug')) else slug end,
      description            = case when p ? 'description' then coalesce(p ->> 'description', '') else description end,
      topic                  = case when p ? 'topic' then btrim(p ->> 'topic') else topic end,
      objective              = case when p ? 'objective' then nullif(btrim(coalesce(p ->> 'objective', '')), '') else objective end,
      terms                  = case when p ? 'terms' then coalesce(p ->> 'terms', '') else terms end,
      timezone               = case when p ? 'timezone' then coalesce(nullif(p ->> 'timezone', ''), 'UTC') else timezone end,
      banner_path            = case when p ? 'banner_path' then nullif(p ->> 'banner_path', '') else banner_path end,
      thumbnail_path         = case when p ? 'thumbnail_path' then nullif(p ->> 'thumbnail_path', '') else thumbnail_path end,
      registration_opens_at  = case when p ? 'registration_opens_at' then (p ->> 'registration_opens_at')::timestamptz else registration_opens_at end,
      registration_closes_at = case when p ? 'registration_closes_at' then (p ->> 'registration_closes_at')::timestamptz else registration_closes_at end
    where id = p_campaign;
  exception when unique_violation then
    raise exception 'The URL slug "%" is already used by another campaign', p ->> 'slug' using errcode = 'P0001';
  end;

  perform public.write_audit('campaign.updated', 'campaign', p_campaign, p_campaign, p - 'terms' - 'description');
  perform public.apply_campaign_schedule(p_campaign);
end;
$$;

-- Moves every week of a DRAFT campaign so week 1 starts at p_start (keeps relative windows).
create or replace function public.reschedule_campaign(p_campaign uuid, p_start timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.campaigns;
  v_delta interval;
begin
  if not public.is_campaign_admin(p_campaign) then
    raise exception 'You are not an administrator of this campaign' using errcode = '42501';
  end if;
  select * into c from public.campaigns where id = p_campaign and deleted_at is null for update;
  if c.status <> 'draft' then
    raise exception 'Only draft campaigns can be rescheduled as a whole; edit individual weeks instead'
      using errcode = 'P0001';
  end if;
  v_delta := p_start - c.start_date;
  perform set_config('borges.defer_schedule_sync', 'on', true);
  update public.campaign_weeks set
    week_start = week_start + v_delta, week_end = week_end + v_delta,
    submission_opens_at = submission_opens_at + v_delta, submission_deadline = submission_deadline + v_delta,
    voting_opens_at = voting_opens_at + v_delta, voting_closes_at = voting_closes_at + v_delta
  where campaign_id = p_campaign;
  perform set_config('borges.defer_schedule_sync', 'off', true);
  update public.campaigns set
    start_date = start_date + v_delta, end_date = end_date + v_delta,
    registration_opens_at = registration_opens_at + v_delta,
    registration_closes_at = registration_closes_at + v_delta
  where id = p_campaign;
  perform public.recompute_campaign_schedule(p_campaign);
  perform public.write_audit('campaign.rescheduled', 'campaign', p_campaign, p_campaign,
                             jsonb_build_object('start', p_start));
end;
$$;

create or replace function public.set_campaign_status(p_campaign uuid, p_action text, p_reason text default null)
returns public.campaign_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.campaigns;
  v_next public.campaign_status;
begin
  if not public.is_campaign_admin(p_campaign) then
    raise exception 'You are not an administrator of this campaign' using errcode = '42501';
  end if;
  select * into c from public.campaigns where id = p_campaign and deleted_at is null for update;
  if not found then
    raise exception 'Campaign not found' using errcode = 'P0002';
  end if;

  case p_action
    when 'publish' then
      if c.status <> 'draft' then
        raise exception 'Only draft campaigns can be published' using errcode = 'P0001';
      end if;
      if now() >= c.end_date then
        raise exception 'This campaign''s schedule is entirely in the past. Update the weeks first' using errcode = 'P0001';
      end if;
      update public.campaigns set status = 'published', published_at = now() where id = c.id;
      -- Publishing a campaign also publishes its draft weeks (themes can be edited afterwards).
      update public.campaign_weeks set status = 'scheduled', published_at = now()
       where campaign_id = c.id and status = 'draft';
      perform public.notify_campaign(c.id, 'everyone', 'campaign_published',
        'New campaign: ' || c.title, c.topic, '/campaigns/' || c.slug, 'campaign_published:' || c.id);
      -- If registration is already open, that announcement covers it: don't send a second one.
      if now() >= c.registration_opens_at then
        insert into public.scheduler_events (dedupe_key) values ('registration_opened:' || c.id)
        on conflict do nothing;
      end if;
      perform public.apply_campaign_schedule(c.id);

    when 'pause' then
      if c.status not in ('published', 'upcoming', 'active') then
        raise exception 'Only published, upcoming or active campaigns can be paused' using errcode = 'P0001';
      end if;
      update public.campaigns set status = 'paused', paused_from_status = c.status where id = c.id;

    when 'resume' then
      if c.status <> 'paused' then
        raise exception 'Only paused campaigns can be resumed' using errcode = 'P0001';
      end if;
      update public.campaigns set status = coalesce(c.paused_from_status, 'published'), paused_from_status = null
       where id = c.id;
      perform public.apply_campaign_schedule(c.id);

    when 'complete' then
      if c.status not in ('active', 'paused') then
        raise exception 'Only active or paused campaigns can be completed early' using errcode = 'P0001';
      end if;
      update public.campaigns set status = 'completed', paused_from_status = null where id = c.id;

    when 'archive' then
      if c.status not in ('completed', 'cancelled') then
        raise exception 'Only completed or cancelled campaigns can be archived' using errcode = 'P0001';
      end if;
      update public.campaigns set status = 'archived' where id = c.id;

    when 'cancel' then
      if c.status in ('completed', 'archived', 'cancelled') then
        raise exception 'This campaign can no longer be cancelled' using errcode = 'P0001';
      end if;
      if nullif(btrim(coalesce(p_reason, '')), '') is null then
        raise exception 'A reason is required to cancel a campaign' using errcode = '22023';
      end if;
      update public.campaigns set status = 'cancelled', cancelled_reason = p_reason, paused_from_status = null
       where id = c.id;

    else
      raise exception 'Unknown action %', p_action using errcode = '22023';
  end case;

  select status into v_next from public.campaigns where id = c.id;
  perform public.write_audit('campaign.' || p_action, 'campaign', c.id, c.id,
                             jsonb_build_object('from', c.status, 'to', v_next, 'reason', p_reason));
  return v_next;
end;
$$;

create or replace function public.delete_campaign(p_campaign uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.campaign_status;
begin
  if not public.is_super_admin() then
    raise exception 'Only super administrators can delete campaigns' using errcode = '42501';
  end if;
  select status into v_status from public.campaigns where id = p_campaign and deleted_at is null for update;
  if not found then
    raise exception 'Campaign not found' using errcode = 'P0002';
  end if;
  if v_status not in ('draft', 'cancelled') then
    raise exception 'Only draft or cancelled campaigns can be deleted. Cancel it first' using errcode = 'P0001';
  end if;
  update public.campaigns set deleted_at = now() where id = p_campaign;
  perform public.write_audit('campaign.deleted', 'campaign', p_campaign, p_campaign, '{}'::jsonb);
end;
$$;

create or replace function public.update_campaign_settings(p_campaign uuid, p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.campaign_settings;
  v_voting_keys text[] := array['voting_rules', 'public_vote_totals', 'participants_can_vote',
                                'ip_votes_per_participant_week', 'ip_votes_per_hour'];
  v_touches_voting boolean;
begin
  select * into s from public.campaign_settings where campaign_id = p_campaign for update;
  if not found then
    raise exception 'Campaign not found' using errcode = 'P0002';
  end if;
  v_touches_voting := p ?| v_voting_keys;

  if v_touches_voting then
    if not public.can_edit_voting(p_campaign) then
      raise exception 'You don''t have permission to change voting settings' using errcode = '42501';
    end if;
    if s.rules_locked_at is not null and not public.is_super_admin() then
      raise exception 'Voting settings are locked because voting has started. Ask a super administrator'
        using errcode = 'P0001';
    end if;
  end if;
  if (p - v_voting_keys) <> '{}'::jsonb and not public.is_campaign_admin(p_campaign) then
    raise exception 'You are not an administrator of this campaign' using errcode = '42501';
  end if;

  update public.campaign_settings set
    voting_rules                  = case when p ? 'voting_rules' then p -> 'voting_rules' else voting_rules end,
    public_vote_totals            = case when p ? 'public_vote_totals' then (p ->> 'public_vote_totals')::boolean else public_vote_totals end,
    participants_can_vote         = case when p ? 'participants_can_vote' then (p ->> 'participants_can_vote')::boolean else participants_can_vote end,
    ip_votes_per_participant_week = case when p ? 'ip_votes_per_participant_week' then (p ->> 'ip_votes_per_participant_week')::smallint else ip_votes_per_participant_week end,
    ip_votes_per_hour             = case when p ? 'ip_votes_per_hour' then (p ->> 'ip_votes_per_hour')::smallint else ip_votes_per_hour end,
    default_allowed_media         = case when p ? 'default_allowed_media'
                                      then array(select jsonb_array_elements_text(p -> 'default_allowed_media'))::public.media_kind[]
                                      else default_allowed_media end,
    default_max_images            = case when p ? 'default_max_images' then (p ->> 'default_max_images')::smallint else default_max_images end,
    default_max_videos            = case when p ? 'default_max_videos' then (p ->> 'default_max_videos')::smallint else default_max_videos end,
    default_max_file_size_mb      = case when p ? 'default_max_file_size_mb' then (p ->> 'default_max_file_size_mb')::integer else default_max_file_size_mb end
  where campaign_id = p_campaign;

  perform public.write_audit(
    case when s.rules_locked_at is not null and v_touches_voting then 'settings.updated_after_lock' else 'settings.updated' end,
    'campaign_settings', p_campaign, p_campaign, p);
end;
$$;

-- ════════════════════════════════════════════════════════════════════════════
-- Week RPCs
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.week_campaign_admin_check(p_week uuid)
returns public.campaign_weeks
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.campaign_weeks;
  v_status public.campaign_status;
begin
  select * into w from public.campaign_weeks where id = p_week for update;
  if not found then
    raise exception 'Week not found' using errcode = 'P0002';
  end if;
  if not public.is_campaign_admin(w.campaign_id) then
    raise exception 'You are not an administrator of this campaign' using errcode = '42501';
  end if;
  select status into v_status from public.campaigns where id = w.campaign_id and deleted_at is null;
  if v_status in ('archived', 'cancelled') then
    raise exception 'Archived or cancelled campaigns cannot be edited' using errcode = 'P0001';
  end if;
  return w;
end;
$$;
revoke execute on function public.week_campaign_admin_check(uuid) from public, anon, authenticated;

create or replace function public.update_campaign_week(p_week uuid, p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.campaign_weeks := public.week_campaign_admin_check(p_week);
begin
  -- Windows that have already passed can't be moved back into the future in a way that reopens them.
  if w.status = 'closed' and (p ?| array['submission_opens_at','submission_deadline','voting_opens_at','voting_closes_at']) then
    raise exception 'This week has closed; its dates can no longer change' using errcode = 'P0001';
  end if;

  update public.campaign_weeks set
    theme_title         = case when p ? 'theme_title' then btrim(p ->> 'theme_title') else theme_title end,
    theme_description   = case when p ? 'theme_description' then nullif(btrim(coalesce(p ->> 'theme_description', '')), '') else theme_description end,
    theme_instructions  = case when p ? 'theme_instructions' then nullif(btrim(coalesce(p ->> 'theme_instructions', '')), '') else theme_instructions end,
    theme_image_path    = case when p ? 'theme_image_path' then nullif(p ->> 'theme_image_path', '') else theme_image_path end,
    week_start          = case when p ? 'week_start' then (p ->> 'week_start')::timestamptz else week_start end,
    week_end            = case when p ? 'week_end' then (p ->> 'week_end')::timestamptz else week_end end,
    submission_opens_at = case when p ? 'submission_opens_at' then (p ->> 'submission_opens_at')::timestamptz else submission_opens_at end,
    submission_deadline = case when p ? 'submission_deadline' then (p ->> 'submission_deadline')::timestamptz else submission_deadline end,
    voting_opens_at     = case when p ? 'voting_opens_at' then (p ->> 'voting_opens_at')::timestamptz else voting_opens_at end,
    voting_closes_at    = case when p ? 'voting_closes_at' then (p ->> 'voting_closes_at')::timestamptz else voting_closes_at end,
    allowed_media       = case when p ? 'allowed_media'
                            then array(select jsonb_array_elements_text(p -> 'allowed_media'))::public.media_kind[]
                            else allowed_media end,
    max_images          = case when p ? 'max_images' then (p ->> 'max_images')::smallint else max_images end,
    max_videos          = case when p ? 'max_videos' then (p ->> 'max_videos')::smallint else max_videos end,
    max_file_size_mb    = case when p ? 'max_file_size_mb' then (p ->> 'max_file_size_mb')::integer else max_file_size_mb end
  where id = p_week;

  perform public.write_audit('week.updated', 'campaign_week', p_week, w.campaign_id, p - 'theme_instructions');
  perform public.apply_campaign_schedule(w.campaign_id);
end;
$$;

create or replace function public.add_campaign_week(p_campaign uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.campaigns;
  s public.campaign_settings;
  v_last public.campaign_weeks;
  v_start timestamptz;
  v_id uuid;
begin
  if not public.is_campaign_admin(p_campaign) then
    raise exception 'You are not an administrator of this campaign' using errcode = '42501';
  end if;
  select * into c from public.campaigns where id = p_campaign and deleted_at is null for update;
  if c.status in ('completed', 'archived', 'cancelled') then
    raise exception 'Weeks can''t be added to a finished campaign' using errcode = 'P0001';
  end if;
  if c.duration_weeks >= 52 then
    raise exception 'A campaign can have at most 52 weeks' using errcode = 'P0001';
  end if;
  select * into s from public.campaign_settings where campaign_id = p_campaign;
  select * into v_last from public.campaign_weeks where campaign_id = p_campaign order by week_number desc limit 1;
  v_start := greatest(v_last.week_end, now());

  insert into public.campaign_weeks (
    campaign_id, week_number, theme_title, week_start, week_end,
    submission_opens_at, submission_deadline, voting_opens_at, voting_closes_at,
    allowed_media, max_images, max_videos, max_file_size_mb, status, published_at)
  values (
    p_campaign, v_last.week_number + 1, 'Week ' || (v_last.week_number + 1) || ' theme', v_start, v_start + interval '7 days',
    v_start, v_start + interval '5 days', v_start + interval '5 days', v_start + interval '7 days',
    s.default_allowed_media, s.default_max_images, s.default_max_videos, s.default_max_file_size_mb,
    'draft', null)
  returning id into v_id;

  perform public.write_audit('week.added', 'campaign_week', v_id, p_campaign, '{}'::jsonb);
  return v_id;
end;
$$;

create or replace function public.delete_campaign_week(p_week uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.campaign_weeks := public.week_campaign_admin_check(p_week);
begin
  if w.status not in ('draft', 'scheduled') or now() >= w.submission_opens_at then
    raise exception 'Only weeks that haven''t started yet can be removed' using errcode = 'P0001';
  end if;
  if (select count(*) from public.campaign_weeks where campaign_id = w.campaign_id) <= 1 then
    raise exception 'A campaign needs at least one week' using errcode = 'P0001';
  end if;
  delete from public.campaign_weeks where id = p_week;
  update public.campaign_weeks set week_number = week_number - 1
   where campaign_id = w.campaign_id and week_number > w.week_number;
  perform public.write_audit('week.deleted', 'campaign_week', p_week, w.campaign_id,
                             jsonb_build_object('week_number', w.week_number));
end;
$$;

-- Reorders the THEMES of weeks that haven't started: p_ids lists those weeks in the
-- desired order. Week numbers and date windows stay in chronological slots; the
-- theme content (title, texts, image, media limits) moves between them.
create or replace function public.reorder_campaign_weeks(p_campaign uuid, p_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_movable uuid[];
begin
  if not public.is_campaign_admin(p_campaign) then
    raise exception 'You are not an administrator of this campaign' using errcode = '42501';
  end if;
  select array_agg(id order by week_number) into v_movable
    from public.campaign_weeks
   where campaign_id = p_campaign and status in ('draft', 'scheduled') and now() < submission_opens_at;

  if v_movable is null
     or cardinality(p_ids) <> cardinality(v_movable)
     or not (p_ids <@ v_movable and v_movable <@ p_ids) then
    raise exception 'Only weeks that haven''t started can be reordered, and all of them must be included'
      using errcode = 'P0001';
  end if;

  -- Slot k (the k-th movable week by number) receives the theme of p_ids[k].
  -- A single UPDATE reads the pre-update values, so themes can swap freely.
  update public.campaign_weeks t set
    theme_title = th.theme_title, theme_description = th.theme_description,
    theme_instructions = th.theme_instructions, theme_image_path = th.theme_image_path,
    allowed_media = th.allowed_media, max_images = th.max_images, max_videos = th.max_videos,
    max_file_size_mb = th.max_file_size_mb
  from (
    select s.id as slot_id, w.*
      from unnest(v_movable) with ordinality as s(id, ord)
      join unnest(p_ids) with ordinality as o(id, ord) on o.ord = s.ord
      join public.campaign_weeks w on w.id = o.id
  ) th
  where t.id = th.slot_id;

  perform public.write_audit('weeks.reordered', 'campaign', p_campaign, p_campaign,
                             jsonb_build_object('order', to_jsonb(p_ids)));
end;
$$;

create or replace function public.set_week_status(p_week uuid, p_action text)
returns public.week_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.campaign_weeks := public.week_campaign_admin_check(p_week);
  v_campaign_status public.campaign_status;
  v_next public.week_status;
begin
  select status into v_campaign_status from public.campaigns where id = w.campaign_id;

  case p_action
    when 'publish' then
      if w.status <> 'draft' then
        raise exception 'This week is already published' using errcode = 'P0001';
      end if;
      update public.campaign_weeks set status = 'scheduled', published_at = now() where id = p_week;

    when 'unpublish' then
      if w.status <> 'scheduled' or now() >= w.submission_opens_at then
        raise exception 'Only weeks that haven''t started can be unpublished' using errcode = 'P0001';
      end if;
      update public.campaign_weeks set status = 'draft', published_at = null where id = p_week;

    when 'close_submissions' then
      if w.status <> 'open' then
        raise exception 'Submissions are not open for this week' using errcode = 'P0001';
      end if;
      update public.campaign_weeks set submission_deadline = now() where id = p_week;

    when 'open_voting' then
      if w.status not in ('open', 'submissions_closed') then
        raise exception 'Voting can only be opened after submissions have opened' using errcode = 'P0001';
      end if;
      if v_campaign_status <> 'active' then
        raise exception 'Voting can only open while the campaign is active' using errcode = 'P0001';
      end if;
      -- Opening voting also closes submissions.
      update public.campaign_weeks set
        submission_deadline = least(submission_deadline, now()),
        voting_opens_at = now(),
        voting_closes_at = greatest(voting_closes_at, now() + interval '1 hour')
      where id = p_week;

    when 'close_voting' then
      if w.status <> 'voting' then
        raise exception 'Voting is not open for this week' using errcode = 'P0001';
      end if;
      -- Close now. (If voting opened within this same instant, nudge the open time back so closes > opens.)
      update public.campaign_weeks set
        voting_opens_at = least(voting_opens_at, now() - interval '1 millisecond'),
        voting_closes_at = now()
       where id = p_week;

    else
      raise exception 'Unknown action %', p_action using errcode = '22023';
  end case;

  perform public.apply_campaign_schedule(w.campaign_id);
  select status into v_next from public.campaign_weeks where id = p_week;
  perform public.write_audit('week.' || p_action, 'campaign_week', p_week, w.campaign_id,
                             jsonb_build_object('from', w.status, 'to', v_next));
  return v_next;
end;
$$;

-- ════════════════════════════════════════════════════════════════════════════
-- Staff assignment (super admin)
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.assign_campaign_staff(
  p_campaign uuid, p_email text, p_role public.campaign_role, p_permissions jsonb default '{}'::jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  if not public.is_super_admin() then
    raise exception 'Only super administrators can assign campaign staff' using errcode = '42501';
  end if;
  select id into v_user from public.profiles
   where email = btrim(p_email)::extensions.citext and deleted_at is null;
  if v_user is null then
    raise exception 'No account uses %. They need to sign in once with Google first', p_email using errcode = 'P0002';
  end if;
  insert into public.campaign_admins (campaign_id, user_id, role, permissions, assigned_by)
  values (p_campaign, v_user, p_role, coalesce(p_permissions, '{}'::jsonb), auth.uid())
  on conflict (campaign_id, user_id)
    do update set role = excluded.role, permissions = excluded.permissions, assigned_by = excluded.assigned_by;
  perform public.write_audit('staff.assigned', 'campaign', p_campaign, p_campaign,
                             jsonb_build_object('user', v_user, 'role', p_role, 'permissions', p_permissions));
  return v_user;
end;
$$;

create or replace function public.remove_campaign_staff(p_campaign uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_super_admin() then
    raise exception 'Only super administrators can remove campaign staff' using errcode = '42501';
  end if;
  delete from public.campaign_admins where campaign_id = p_campaign and user_id = p_user;
  perform public.write_audit('staff.removed', 'campaign', p_campaign, p_campaign, jsonb_build_object('user', p_user));
end;
$$;

-- Staff list with names for the campaign's staff (profiles RLS hides other users).
create or replace function public.list_campaign_staff(p_campaign uuid)
returns table (user_id uuid, full_name text, email text, role public.campaign_role, permissions jsonb, assigned_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select ca.user_id, p.full_name, p.email::text, ca.role, ca.permissions, ca.created_at
    from public.campaign_admins ca
    join public.profiles p on p.id = ca.user_id
   where ca.campaign_id = p_campaign
     and public.is_campaign_staff(p_campaign)
   order by ca.role, p.full_name;
$$;

-- ── Grants for RPCs callable by signed-in users (each checks roles itself) ─
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.create_campaign_with_weeks(jsonb)',
    'public.update_campaign(uuid, jsonb)',
    'public.reschedule_campaign(uuid, timestamptz)',
    'public.set_campaign_status(uuid, text, text)',
    'public.delete_campaign(uuid)',
    'public.update_campaign_settings(uuid, jsonb)',
    'public.update_campaign_week(uuid, jsonb)',
    'public.add_campaign_week(uuid)',
    'public.delete_campaign_week(uuid)',
    'public.reorder_campaign_weeks(uuid, uuid[])',
    'public.set_week_status(uuid, text)',
    'public.assign_campaign_staff(uuid, text, public.campaign_role, jsonb)',
    'public.remove_campaign_staff(uuid, uuid)',
    'public.list_campaign_staff(uuid)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;

-- ════════════════════════════════════════════════════════════════════════════
-- Row Level Security (writes go through the RPCs above)
-- ════════════════════════════════════════════════════════════════════════════

alter table public.campaigns         enable row level security;
alter table public.campaign_admins   enable row level security;
alter table public.campaign_settings enable row level security;
alter table public.campaign_weeks    enable row level security;

create policy campaigns_select_public on public.campaigns
  for select to anon, authenticated
  using (deleted_at is null and public.campaign_is_public(status));
create policy campaigns_select_staff on public.campaigns
  for select to authenticated
  using (deleted_at is null and (select public.is_campaign_staff(id)));
create policy campaigns_select_super on public.campaigns
  for select to authenticated
  using ((select public.is_super_admin()));

create policy campaign_admins_select on public.campaign_admins
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_campaign_staff(campaign_id)));

create policy campaign_settings_select_public on public.campaign_settings
  for select to anon, authenticated
  using (exists (select 1 from public.campaigns c
                  where c.id = campaign_id and c.deleted_at is null and public.campaign_is_public(c.status)));
create policy campaign_settings_select_staff on public.campaign_settings
  for select to authenticated
  using ((select public.is_campaign_staff(campaign_id)));

create policy campaign_weeks_select_public on public.campaign_weeks
  for select to anon, authenticated
  using (status <> 'draft' and exists (
           select 1 from public.campaigns c
            where c.id = campaign_id and c.deleted_at is null and public.campaign_is_public(c.status)));
create policy campaign_weeks_select_staff on public.campaign_weeks
  for select to authenticated
  using ((select public.is_campaign_staff(campaign_id)));

revoke insert, update, delete on public.campaigns, public.campaign_admins,
                                 public.campaign_settings, public.campaign_weeks
  from anon, authenticated;

-- Campaign staff can read their campaign's audit trail.
create policy audit_logs_select_campaign_staff on public.audit_logs
  for select to authenticated
  using (campaign_id is not null and (select public.is_campaign_admin(campaign_id)));

-- ════════════════════════════════════════════════════════════════════════════
-- Storage: campaign-assets (banners, thumbnails, theme images)
-- Public bucket: these images are marketing content meant to be seen. Object
-- names are random UUIDs, so draft assets aren't discoverable. Only the
-- campaign's admins can write under {campaign_id}/.
-- ════════════════════════════════════════════════════════════════════════════

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('campaign-assets', 'campaign-assets', true, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy campaign_assets_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'campaign-assets'
              and public.is_campaign_admin(public.try_uuid((storage.foldername(name))[1])));
create policy campaign_assets_update on storage.objects
  for update to authenticated
  using (bucket_id = 'campaign-assets'
         and public.is_campaign_admin(public.try_uuid((storage.foldername(name))[1])));
create policy campaign_assets_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'campaign-assets'
         and public.is_campaign_admin(public.try_uuid((storage.foldername(name))[1])));
create policy campaign_assets_select_staff on storage.objects
  for select to authenticated
  using (bucket_id = 'campaign-assets'
         and public.is_campaign_staff(public.try_uuid((storage.foldername(name))[1])));

-- ════════════════════════════════════════════════════════════════════════════
-- Scheduler: every 5 minutes (pg_cron is available on Supabase; skipped where it isn't)
-- ════════════════════════════════════════════════════════════════════════════
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    execute 'create extension if not exists pg_cron';
    execute $cron$select cron.schedule('borges-run-scheduler', '*/5 * * * *', 'select public.run_scheduler()')$cron$;
  end if;
end;
$$;
