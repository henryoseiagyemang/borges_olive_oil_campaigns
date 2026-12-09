-- ════════════════════════════════════════════════════════════════════════════
-- Phase 3 · Participants
-- participants (unique BRG-number), campaign_participants (joining, terms,
-- disqualification), participant-aware notifications, avatars bucket,
-- staff participant search.
-- ════════════════════════════════════════════════════════════════════════════

create type public.participation_status as enum ('active', 'disqualified', 'withdrawn');

create sequence public.participant_number_seq start with 1 increment by 1;

-- ── participants ───────────────────────────────────────────────────────────
create table public.participants (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null unique references public.profiles (id) on delete cascade,
  participant_number  text not null unique
                        default ('BRG-' || lpad(nextval('public.participant_number_seq')::text, 6, '0')),
  registered_at       timestamptz not null default now(),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create trigger participants_set_updated_at
  before update on public.participants
  for each row execute function public.set_updated_at();

-- ── campaign_participants ──────────────────────────────────────────────────
create table public.campaign_participants (
  id                   uuid primary key default gen_random_uuid(),
  campaign_id          uuid not null references public.campaigns (id) on delete cascade,
  participant_id       uuid not null references public.participants (id) on delete cascade,
  status               public.participation_status not null default 'active',
  accepted_terms_at    timestamptz not null,
  disqualified_reason  text,
  disqualified_by      uuid references public.profiles (id) on delete set null,
  disqualified_at      timestamptz,
  withdrawn_at         timestamptz,
  joined_at            timestamptz not null default now(),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (campaign_id, participant_id),
  constraint campaign_participants_disqualify_chk
    check (status <> 'disqualified' or (disqualified_reason is not null and disqualified_at is not null))
);

create index campaign_participants_participant_idx on public.campaign_participants (participant_id);
create index campaign_participants_campaign_status_idx on public.campaign_participants (campaign_id, status);

create trigger campaign_participants_set_updated_at
  before update on public.campaign_participants
  for each row execute function public.set_updated_at();

-- ════════════════════════════════════════════════════════════════════════════
-- Helpers (SECURITY DEFINER: used inside RLS policies, so they must not
-- re-enter the same policies)
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.current_participant_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.participants where user_id = auth.uid();
$$;

-- True when the caller is staff of at least one campaign the participant joined.
create or replace function public.is_staff_of_participant(p_participant uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_super_admin()
      or exists (
        select 1 from public.campaign_participants cp
         where cp.participant_id = p_participant and public.is_campaign_staff(cp.campaign_id)
      );
$$;

-- True when the caller is staff of a campaign the given user participates in.
create or replace function public.is_staff_of_user(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.participants pa
      join public.campaign_participants cp on cp.participant_id = pa.id
     where pa.user_id = p_user and public.is_campaign_staff(cp.campaign_id)
  );
$$;

revoke execute on function public.current_participant_id() from public, anon;
revoke execute on function public.is_staff_of_participant(uuid) from public, anon;
revoke execute on function public.is_staff_of_user(uuid) from public, anon;
grant execute on function public.current_participant_id() to authenticated, service_role;
grant execute on function public.is_staff_of_participant(uuid) to authenticated, service_role;
grant execute on function public.is_staff_of_user(uuid) to authenticated, service_role;

-- ════════════════════════════════════════════════════════════════════════════
-- Notifications: add the 'participants' audience; notify participants when
-- a week opens, voting opens and the campaign ends.
-- ════════════════════════════════════════════════════════════════════════════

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
         or (p_audience = 'participants' and exists (
               select 1 from public.campaign_participants cp
                 join public.participants pa on pa.id = cp.participant_id
                where cp.campaign_id = p_campaign and cp.status = 'active' and pa.user_id = p.id))
       )
  loop
    perform public.emit_notification(v_user, p_type, p_title, p_body, p_link,
                                     jsonb_build_object('campaign_id', p_campaign));
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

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
        perform public.notify_campaign(c.id, 'participants', 'campaign_completed',
          c.title || ' has ended', 'Thank you for taking part! See how everyone did on the leaderboard.',
          '/campaigns/' || c.slug, 'campaign_completed_participants:' || c.id);
      end if;
      c.status := v_target;
    end if;
  end if;

  -- Weeks advance only while the campaign is running (not draft/published/paused/cancelled).
  if c.status in ('upcoming', 'active', 'completed') then
    for w in
      select * from public.campaign_weeks
       where campaign_id = c.id and status not in ('draft', 'closed')
       order by week_number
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

        -- Tell participants about stages they haven't already passed (no stale alerts for skipped stages).
        if v_week_target = 'open' then
          perform public.notify_campaign(c.id, 'participants', 'week_published',
            'Week ' || w.week_number || ' is live: ' || w.theme_title,
            'Submissions are open. Read the theme and share your entry.',
            '/campaigns/' || c.slug, 'week_open:' || w.id);
        elsif v_week_target = 'voting' then
          perform public.notify_campaign(c.id, 'participants', 'voting_opened',
            'Voting is open for week ' || w.week_number,
            'Share your entry so friends and family can vote for you.',
            '/campaigns/' || c.slug, 'voting_open:' || w.id);
        end if;
      end if;
    end loop;
  end if;

  return v_changes;
end;
$$;

-- ════════════════════════════════════════════════════════════════════════════
-- Participant RPCs
-- ════════════════════════════════════════════════════════════════════════════

-- Completes the participant profile and assigns a participant number (idempotent).
create or replace function public.become_participant(p_full_name text, p_phone text, p_bio text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_number text;
begin
  if auth.uid() is null then
    raise exception 'Please sign in first' using errcode = '42501';
  end if;
  if not public.is_active_user() then
    raise exception 'Your account is suspended' using errcode = 'P0001';
  end if;
  if nullif(btrim(coalesce(p_phone, '')), '') is null then
    raise exception 'A phone number is required so we can contact winners' using errcode = '22023';
  end if;

  update public.profiles
     set full_name = btrim(p_full_name),
         phone = btrim(p_phone),
         bio = nullif(btrim(coalesce(p_bio, '')), '')
   where id = auth.uid();

  insert into public.participants (user_id) values (auth.uid())
  on conflict (user_id) do nothing;

  select participant_number into v_number from public.participants where user_id = auth.uid();
  perform public.write_audit('participant.registered', 'participant',
                             (select id from public.participants where user_id = auth.uid()), null,
                             jsonb_build_object('number', v_number));
  return v_number;
end;
$$;

create or replace function public.join_campaign(p_campaign uuid, p_accept_terms boolean)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.campaigns;
  v_participant uuid := public.current_participant_id();
  v_existing public.campaign_participants;
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Please sign in first' using errcode = '42501';
  end if;
  if not public.is_active_user() then
    raise exception 'Your account is suspended' using errcode = 'P0001';
  end if;
  if v_participant is null then
    raise exception 'Complete your participant profile before joining a campaign' using errcode = 'P0001';
  end if;
  if not coalesce(p_accept_terms, false) then
    raise exception 'You need to accept the campaign terms to join' using errcode = '22023';
  end if;

  select * into c from public.campaigns where id = p_campaign and deleted_at is null;
  if not found or not public.campaign_is_public(c.status) then
    raise exception 'Campaign not found' using errcode = 'P0002';
  end if;
  if c.status not in ('upcoming', 'active') or now() < c.registration_opens_at then
    raise exception 'Registration for this campaign hasn''t opened yet' using errcode = 'P0001';
  end if;
  if now() >= c.registration_closes_at then
    raise exception 'Registration for this campaign has closed' using errcode = 'P0001';
  end if;

  select * into v_existing from public.campaign_participants
   where campaign_id = p_campaign and participant_id = v_participant for update;
  if found then
    if v_existing.status = 'active' then
      return v_existing.id;
    elsif v_existing.status = 'disqualified' then
      raise exception 'You were disqualified from this campaign' using errcode = 'P0001';
    end if;
    update public.campaign_participants
       set status = 'active', accepted_terms_at = now(), withdrawn_at = null
     where id = v_existing.id;
    v_id := v_existing.id;
  else
    insert into public.campaign_participants (campaign_id, participant_id, accepted_terms_at)
    values (p_campaign, v_participant, now())
    returning id into v_id;
  end if;

  perform public.write_audit('participant.joined', 'campaign_participant', v_id, p_campaign, '{}'::jsonb);
  return v_id;
end;
$$;

create or replace function public.withdraw_from_campaign(p_campaign uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  update public.campaign_participants
     set status = 'withdrawn', withdrawn_at = now()
   where campaign_id = p_campaign
     and participant_id = public.current_participant_id()
     and status = 'active'
  returning id into v_id;
  if v_id is null then
    raise exception 'You''re not an active participant in this campaign' using errcode = 'P0001';
  end if;
  perform public.write_audit('participant.withdrew', 'campaign_participant', v_id, p_campaign, '{}'::jsonb);
end;
$$;

create or replace function public.disqualify_participant(p_campaign_participant uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  cp public.campaign_participants;
  v_user uuid;
  v_title text;
begin
  select * into cp from public.campaign_participants where id = p_campaign_participant for update;
  if not found then
    raise exception 'Participant not found' using errcode = 'P0002';
  end if;
  if not public.is_campaign_admin(cp.campaign_id) then
    raise exception 'You are not an administrator of this campaign' using errcode = '42501';
  end if;
  if nullif(btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'A reason is required to disqualify a participant' using errcode = '22023';
  end if;
  if cp.status = 'disqualified' then
    raise exception 'This participant is already disqualified' using errcode = 'P0001';
  end if;

  update public.campaign_participants
     set status = 'disqualified', disqualified_reason = btrim(p_reason),
         disqualified_by = auth.uid(), disqualified_at = now()
   where id = cp.id;

  select pa.user_id into v_user from public.participants pa where pa.id = cp.participant_id;
  select title into v_title from public.campaigns where id = cp.campaign_id;
  perform public.emit_notification(v_user, 'system', 'You have been disqualified from ' || v_title,
                                   'Reason: ' || btrim(p_reason), '/portal/campaigns',
                                   jsonb_build_object('campaign_id', cp.campaign_id));
  perform public.write_audit('participant.disqualified', 'campaign_participant', cp.id, cp.campaign_id,
                             jsonb_build_object('reason', p_reason));
end;
$$;

create or replace function public.reinstate_participant(p_campaign_participant uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  cp public.campaign_participants;
  v_user uuid;
  v_title text;
begin
  select * into cp from public.campaign_participants where id = p_campaign_participant for update;
  if not found then
    raise exception 'Participant not found' using errcode = 'P0002';
  end if;
  if not public.is_campaign_admin(cp.campaign_id) then
    raise exception 'You are not an administrator of this campaign' using errcode = '42501';
  end if;
  if cp.status <> 'disqualified' then
    raise exception 'Only disqualified participants can be reinstated' using errcode = 'P0001';
  end if;

  update public.campaign_participants
     set status = 'active', disqualified_reason = null, disqualified_by = null, disqualified_at = null
   where id = cp.id;

  select pa.user_id into v_user from public.participants pa where pa.id = cp.participant_id;
  select title into v_title from public.campaigns where id = cp.campaign_id;
  perform public.emit_notification(v_user, 'system', 'You have been reinstated in ' || v_title,
                                   'You can take part again.', '/portal/campaigns',
                                   jsonb_build_object('campaign_id', cp.campaign_id));
  perform public.write_audit('participant.reinstated', 'campaign_participant', cp.id, cp.campaign_id, '{}'::jsonb);
end;
$$;

-- Staff participant search. SECURITY INVOKER: RLS limits rows to what the caller may see.
create or replace function public.admin_list_participants(
  p_campaign uuid default null,
  p_query text default null,
  p_status public.participation_status default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  participant_id uuid,
  user_id uuid,
  participant_number text,
  full_name text,
  email text,
  phone text,
  avatar_path text,
  account_status public.account_status,
  registered_at timestamptz,
  campaigns jsonb,
  total_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with q as (
    select nullif(btrim(coalesce(p_query, '')), '') as term
  ), base as (
    select pa.id, pa.user_id, pa.participant_number, pr.full_name, pr.email::text as email, pr.phone,
           pr.avatar_path, pr.account_status, pa.registered_at,
           coalesce((
             select jsonb_agg(jsonb_build_object(
                      'campaign_participant_id', cp.id, 'campaign_id', cp.campaign_id, 'title', c.title,
                      'status', cp.status, 'joined_at', cp.joined_at) order by cp.joined_at desc)
               from public.campaign_participants cp
               join public.campaigns c on c.id = cp.campaign_id
              where cp.participant_id = pa.id
                and (p_campaign is null or cp.campaign_id = p_campaign)
           ), '[]'::jsonb) as campaigns
      from public.participants pa
      join public.profiles pr on pr.id = pa.user_id, q
     where (p_campaign is null and p_status is null
            or exists (select 1 from public.campaign_participants cp
                        where cp.participant_id = pa.id
                          and (p_campaign is null or cp.campaign_id = p_campaign)
                          and (p_status is null or cp.status = p_status)))
       and (q.term is null
            or pr.full_name ilike '%' || q.term || '%'
            or pr.email::text ilike '%' || q.term || '%'
            or pa.participant_number ilike '%' || q.term || '%')
  )
  select b.id, b.user_id, b.participant_number, b.full_name, b.email, b.phone, b.avatar_path,
         b.account_status, b.registered_at, b.campaigns, count(*) over ()
    from base b
   order by b.registered_at desc
   limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.become_participant(text, text, text)',
    'public.join_campaign(uuid, boolean)',
    'public.withdraw_from_campaign(uuid)',
    'public.disqualify_participant(uuid, text)',
    'public.reinstate_participant(uuid)',
    'public.admin_list_participants(uuid, text, public.participation_status, integer, integer)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;

-- ════════════════════════════════════════════════════════════════════════════
-- Row Level Security
-- ════════════════════════════════════════════════════════════════════════════

alter table public.participants          enable row level security;
alter table public.campaign_participants enable row level security;

create policy participants_select on public.participants
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_staff_of_participant(id)));

create policy campaign_participants_select on public.campaign_participants
  for select to authenticated
  using (participant_id = (select public.current_participant_id())
         or (select public.is_campaign_staff(campaign_id)));

revoke insert, update, delete on public.participants, public.campaign_participants from anon, authenticated;
revoke all on public.participants, public.campaign_participants from anon;

-- Campaign staff can read the profiles of their campaigns' participants.
create policy profiles_select_campaign_staff on public.profiles
  for select to authenticated
  using ((select public.is_staff_of_user(id)));

-- Avatars must live in the user's own folder of the avatars bucket.
create or replace function public.guard_avatar_path()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.avatar_path is distinct from old.avatar_path
     and new.avatar_path is not null
     and new.avatar_path !~ ('^' || new.id::text || '/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$') then
    raise exception 'Invalid avatar path' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger profiles_guard_avatar_path
  before update of avatar_path on public.profiles
  for each row execute function public.guard_avatar_path();

-- ════════════════════════════════════════════════════════════════════════════
-- Storage: avatars (public read; owner-only write under {user_id}/)
-- ════════════════════════════════════════════════════════════════════════════

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy avatars_insert_own on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy avatars_update_own on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy avatars_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy avatars_select_own on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
