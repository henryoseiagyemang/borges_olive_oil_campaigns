-- ════════════════════════════════════════════════════════════════════════════
-- Phase 4 · Submissions & moderation
-- submissions, submission_media, moderation_logs, submission_exceptions,
-- private `submissions` bucket, per-week max video length.
--
-- Upload flow:
--   1. create_submission()          → draft row (window + participation checked)
--   2. browser uploads to storage   → storage RLS checks owner + draft + window
--   3. server action verifies magic bytes, then register_submission_media()
--      (service_role only) checks the object exists with matching size/type
--      and the week's limits before recording it
--   4. submit_submission()          → pending_review
--   5. transition_submission()      → approved / rejected / flagged (staff)
-- ════════════════════════════════════════════════════════════════════════════

create type public.submission_status as enum
  ('draft', 'pending_review', 'approved', 'rejected', 'flagged', 'withdrawn');

-- ── Per-week maximum video length (default 90 s; videos are compressed in the browser) ──
alter table public.campaign_weeks
  add column max_video_seconds smallint not null default 90 check (max_video_seconds between 5 and 600);
alter table public.campaign_settings
  add column default_max_video_seconds smallint not null default 90 check (default_max_video_seconds between 5 and 600);

-- ── submissions ────────────────────────────────────────────────────────────
create table public.submissions (
  id                       uuid primary key default gen_random_uuid(),
  campaign_id              uuid not null references public.campaigns (id) on delete cascade,
  campaign_week_id         uuid not null references public.campaign_weeks (id) on delete cascade,
  campaign_participant_id  uuid not null references public.campaign_participants (id) on delete cascade,
  title                    text not null check (char_length(btrim(title)) between 2 and 120),
  caption                  text check (caption is null or char_length(caption) <= 1000),
  status                   public.submission_status not null default 'draft',
  rejection_reason         text,
  submitted_at             timestamptz,
  reviewed_by              uuid references public.profiles (id) on delete set null,
  reviewed_at              timestamptz,
  approved_at              timestamptz,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  deleted_at               timestamptz,
  constraint submissions_rejection_reason_chk check (status <> 'rejected' or rejection_reason is not null)
);

create unique index submissions_one_per_week_uq
  on public.submissions (campaign_participant_id, campaign_week_id) where deleted_at is null;
create index submissions_campaign_status_idx on public.submissions (campaign_id, status);
create index submissions_week_status_idx on public.submissions (campaign_week_id, status);
create index submissions_queue_idx on public.submissions (status, submitted_at) where deleted_at is null;

create trigger submissions_set_updated_at
  before update on public.submissions
  for each row execute function public.set_updated_at();

-- ── submission_media ───────────────────────────────────────────────────────
create table public.submission_media (
  id                       uuid primary key default gen_random_uuid(),
  submission_id            uuid not null references public.submissions (id) on delete cascade,
  campaign_id              uuid not null references public.campaigns (id) on delete cascade,
  campaign_week_id         uuid not null references public.campaign_weeks (id) on delete cascade,
  campaign_participant_id  uuid not null references public.campaign_participants (id) on delete cascade,
  kind                     public.media_kind not null,
  storage_path             text not null unique,
  thumbnail_path           text unique,
  original_filename        text not null check (char_length(original_filename) between 1 and 255),
  mime_type                text not null check (mime_type in
                             ('image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime', 'video/webm')),
  size_bytes               bigint not null check (size_bytes > 0),
  width                    integer check (width is null or width > 0),
  height                   integer check (height is null or height > 0),
  duration_seconds         numeric(8, 2) check (duration_seconds is null or duration_seconds >= 0),
  alt_text                 text check (alt_text is null or char_length(alt_text) <= 300),
  sort_order               smallint not null default 0,
  uploaded_at              timestamptz not null default now(),
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  constraint submission_media_kind_mime_chk check (
    (kind = 'image' and mime_type like 'image/%') or (kind = 'video' and mime_type like 'video/%'))
);

create index submission_media_submission_idx on public.submission_media (submission_id, sort_order);
create index submission_media_library_idx on public.submission_media (campaign_id, campaign_week_id, kind);

create trigger submission_media_set_updated_at
  before update on public.submission_media
  for each row execute function public.set_updated_at();

-- ── moderation_logs (append-only) ──────────────────────────────────────────
create table public.moderation_logs (
  id             uuid primary key default gen_random_uuid(),
  submission_id  uuid not null references public.submissions (id) on delete cascade,
  actor_id       uuid references public.profiles (id) on delete set null,
  from_status    public.submission_status,
  to_status      public.submission_status not null,
  reason         text,
  created_at     timestamptz not null default now()
);
create index moderation_logs_submission_idx on public.moderation_logs (submission_id, created_at);

-- ── submission_exceptions (late-submission overrides) ──────────────────────
create table public.submission_exceptions (
  id                       uuid primary key default gen_random_uuid(),
  campaign_week_id         uuid not null references public.campaign_weeks (id) on delete cascade,
  campaign_participant_id  uuid not null references public.campaign_participants (id) on delete cascade,
  reason                   text not null check (char_length(btrim(reason)) >= 3),
  expires_at               timestamptz not null,
  granted_by               uuid references public.profiles (id) on delete set null,
  created_at               timestamptz not null default now(),
  unique (campaign_week_id, campaign_participant_id)
);

-- ════════════════════════════════════════════════════════════════════════════
-- Rule helpers
-- ════════════════════════════════════════════════════════════════════════════

-- Can this participation submit for this week right now (window open, or an exception)?
create or replace function public.can_submit_for_week(p_week uuid, p_campaign_participant uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.campaign_weeks w
      join public.campaigns c on c.id = w.campaign_id and c.deleted_at is null
      join public.campaign_participants cp on cp.id = p_campaign_participant and cp.campaign_id = c.id
      join public.participants pa on pa.id = cp.participant_id
      join public.profiles pr on pr.id = pa.user_id
     where w.id = p_week
       and cp.status = 'active'
       and pr.account_status = 'active'
       and c.status in ('upcoming', 'active')
       and w.status <> 'draft'
       and (
         (now() >= w.submission_opens_at and now() < w.submission_deadline)
         or exists (
           select 1 from public.submission_exceptions e
            where e.campaign_week_id = w.id and e.campaign_participant_id = cp.id and e.expires_at > now())
       )
  );
$$;

-- The caller owns the submission (through their participation).
create or replace function public.owns_submission(p_submission uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.submissions s
      join public.campaign_participants cp on cp.id = s.campaign_participant_id
      join public.participants pa on pa.id = cp.participant_id
     where s.id = p_submission and pa.user_id = auth.uid()
  );
$$;

-- Public = approved, not deleted, active participation, campaign publicly visible.
create or replace function public.submission_is_public(p_submission uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.submissions s
      join public.campaigns c on c.id = s.campaign_id
      join public.campaign_participants cp on cp.id = s.campaign_participant_id
     where s.id = p_submission
       and s.status = 'approved' and s.deleted_at is null
       and cp.status = 'active'
       and c.deleted_at is null and public.campaign_is_public(c.status)
  );
$$;

-- Storage object name: {campaign}/{week}/{campaign_participant}/{submission}/{file} or .../thumbs/{file}
create or replace function public.submission_id_from_path(p_name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select public.try_uuid(split_part(p_name, '/', 4));
$$;

-- May the caller upload this object? Path must match their draft/rejected submission and the window must be open.
create or replace function public.can_upload_submission_object(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.submissions s
     where s.id = public.submission_id_from_path(p_name)
       and s.deleted_at is null
       and split_part(p_name, '/', 1) = s.campaign_id::text
       and split_part(p_name, '/', 2) = s.campaign_week_id::text
       and split_part(p_name, '/', 3) = s.campaign_participant_id::text
       and s.status in ('draft', 'rejected')
       and public.owns_submission(s.id)
       and public.can_submit_for_week(s.campaign_week_id, s.campaign_participant_id)
  );
$$;

create or replace function public.can_read_submission_object(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.submissions s
     where s.id = public.submission_id_from_path(p_name)
       and (public.owns_submission(s.id)
            or public.is_campaign_staff(s.campaign_id)
            or public.submission_is_public(s.id))
  );
$$;

revoke execute on function public.can_submit_for_week(uuid, uuid) from public, anon;
revoke execute on function public.owns_submission(uuid) from public, anon;
grant execute on function public.can_submit_for_week(uuid, uuid) to authenticated, service_role;
grant execute on function public.owns_submission(uuid) to authenticated, service_role;
-- submission_is_public / can_read_submission_object are used by anon policies (signed URLs for the gallery).
grant execute on function public.submission_is_public(uuid) to anon, authenticated, service_role;
grant execute on function public.can_read_submission_object(text) to anon, authenticated, service_role;

-- ════════════════════════════════════════════════════════════════════════════
-- Participant RPCs
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.log_moderation(
  p_submission uuid, p_from public.submission_status, p_to public.submission_status, p_reason text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.moderation_logs (submission_id, actor_id, from_status, to_status, reason)
  values (p_submission, auth.uid(), p_from, p_to, nullif(btrim(coalesce(p_reason, '')), ''));
$$;
revoke execute on function public.log_moderation(uuid, public.submission_status, public.submission_status, text)
  from public, anon, authenticated;

-- Starts (or resumes) the caller's entry for a week. Returns the submission id.
create or replace function public.create_submission(p_week uuid, p_title text, p_caption text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.campaign_weeks;
  v_cp uuid;
  s public.submissions;
begin
  select * into w from public.campaign_weeks where id = p_week;
  if not found then
    raise exception 'Week not found' using errcode = 'P0002';
  end if;
  select cp.id into v_cp
    from public.campaign_participants cp
   where cp.campaign_id = w.campaign_id and cp.participant_id = public.current_participant_id();
  if v_cp is null then
    raise exception 'Join this campaign before submitting' using errcode = 'P0001';
  end if;
  if not public.can_submit_for_week(p_week, v_cp) then
    raise exception 'Submissions for this week are closed' using errcode = 'P0001';
  end if;

  select * into s from public.submissions
   where campaign_participant_id = v_cp and campaign_week_id = p_week and deleted_at is null
   for update;

  if found then
    if s.status in ('pending_review', 'approved', 'flagged') then
      raise exception 'You''ve already submitted an entry for this week' using errcode = 'P0001';
    end if;
    update public.submissions
       set title = btrim(p_title), caption = nullif(btrim(coalesce(p_caption, '')), ''),
           status = case when s.status = 'withdrawn' then 'draft'::public.submission_status else s.status end
     where id = s.id;
    if s.status = 'withdrawn' then
      perform public.log_moderation(s.id, 'withdrawn', 'draft', 'Restarted by participant');
    end if;
    return s.id;
  end if;

  insert into public.submissions (campaign_id, campaign_week_id, campaign_participant_id, title, caption)
  values (w.campaign_id, p_week, v_cp, btrim(p_title), nullif(btrim(coalesce(p_caption, '')), ''))
  returning id into s.id;
  return s.id;
end;
$$;

create or replace function public.update_submission(p_submission uuid, p_title text, p_caption text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.submissions;
begin
  select * into s from public.submissions where id = p_submission and deleted_at is null for update;
  if not found or not public.owns_submission(p_submission) then
    raise exception 'Entry not found' using errcode = 'P0002';
  end if;
  if s.status not in ('draft', 'rejected') then
    raise exception 'This entry can no longer be edited' using errcode = 'P0001';
  end if;
  update public.submissions
     set title = btrim(p_title), caption = nullif(btrim(coalesce(p_caption, '')), '')
   where id = p_submission;
end;
$$;

-- Called by the server (service role) after it has verified the file's magic bytes.
create or replace function public.register_submission_media(
  p_user uuid,
  p_submission uuid,
  p_storage_path text,
  p_thumbnail_path text,
  p_kind public.media_kind,
  p_original_filename text,
  p_width integer default null,
  p_height integer default null,
  p_duration_seconds numeric default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.submissions;
  w public.campaign_weeks;
  v_owner uuid;
  v_size bigint;
  v_mime text;
  v_count integer;
  v_limit integer;
  v_label text;
  v_id uuid;
  v_prefix text;
begin
  select * into s from public.submissions where id = p_submission and deleted_at is null for update;
  if not found then
    raise exception 'Entry not found' using errcode = 'P0002';
  end if;
  select pa.user_id into v_owner
    from public.campaign_participants cp join public.participants pa on pa.id = cp.participant_id
   where cp.id = s.campaign_participant_id;
  if v_owner is distinct from p_user then
    raise exception 'Entry not found' using errcode = 'P0002';
  end if;
  if s.status not in ('draft', 'rejected') then
    raise exception 'This entry can no longer be edited' using errcode = 'P0001';
  end if;
  if not public.can_submit_for_week(s.campaign_week_id, s.campaign_participant_id) then
    raise exception 'Submissions for this week are closed' using errcode = 'P0001';
  end if;

  v_prefix := s.campaign_id || '/' || s.campaign_week_id || '/' || s.campaign_participant_id || '/' || s.id || '/';
  if left(p_storage_path, length(v_prefix)) <> v_prefix
     or (p_thumbnail_path is not null and left(p_thumbnail_path, length(v_prefix || 'thumbs/')) <> v_prefix || 'thumbs/') then
    raise exception 'Invalid file location' using errcode = '22023';
  end if;

  -- The object must really exist in storage; trust its recorded size and type, not the client.
  select (o.metadata ->> 'size')::bigint, o.metadata ->> 'mimetype' into v_size, v_mime
    from storage.objects o where o.bucket_id = 'submissions' and o.name = p_storage_path;
  if v_size is null then
    raise exception 'The upload didn''t complete. Please try again' using errcode = 'P0001';
  end if;
  if p_thumbnail_path is not null and not exists (
       select 1 from storage.objects o where o.bucket_id = 'submissions' and o.name = p_thumbnail_path) then
    raise exception 'The preview image didn''t upload. Please try again' using errcode = 'P0001';
  end if;

  select * into w from public.campaign_weeks where id = s.campaign_week_id;
  v_label := case p_kind when 'image' then 'photos' else 'videos' end;
  v_limit := case p_kind when 'image' then w.max_images else w.max_videos end;
  if not (p_kind = any (w.allowed_media)) then
    raise exception 'Only % are accepted this week',
      (select string_agg(case k when 'image' then 'photos' else 'videos' end, ' and ') from unnest(w.allowed_media) k)
      using errcode = 'P0001';
  end if;
  if v_size > w.max_file_size_mb::bigint * 1024 * 1024 then
    raise exception 'Files must be % MB or smaller this week', w.max_file_size_mb using errcode = 'P0001';
  end if;
  if p_kind = 'video' and p_duration_seconds is not null and p_duration_seconds > w.max_video_seconds + 1 then
    raise exception 'Videos must be % seconds or shorter this week', w.max_video_seconds using errcode = 'P0001';
  end if;
  select count(*) into v_count from public.submission_media where submission_id = s.id and kind = p_kind;
  if v_count >= v_limit then
    raise exception 'You''ve reached the limit of % % for this week', v_limit, v_label using errcode = 'P0001';
  end if;

  insert into public.submission_media (
    submission_id, campaign_id, campaign_week_id, campaign_participant_id, kind, storage_path, thumbnail_path,
    original_filename, mime_type, size_bytes, width, height, duration_seconds, sort_order)
  values (
    s.id, s.campaign_id, s.campaign_week_id, s.campaign_participant_id, p_kind, p_storage_path, p_thumbnail_path,
    left(p_original_filename, 255), v_mime, v_size, p_width, p_height, p_duration_seconds,
    (select coalesce(max(sort_order), -1) + 1 from public.submission_media where submission_id = s.id))
  returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.register_submission_media(uuid, uuid, text, text, public.media_kind, text, integer, integer, numeric)
  from public, anon, authenticated;
grant execute on function public.register_submission_media(uuid, uuid, text, text, public.media_kind, text, integer, integer, numeric)
  to service_role;

-- Removes a media row; returns the storage paths so the caller can delete the objects.
create or replace function public.remove_submission_media(p_media uuid)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.submission_media;
  v_status public.submission_status;
begin
  select * into m from public.submission_media where id = p_media;
  if not found or not public.owns_submission(m.submission_id) then
    raise exception 'File not found' using errcode = 'P0002';
  end if;
  select status into v_status from public.submissions where id = m.submission_id;
  if v_status not in ('draft', 'rejected') then
    raise exception 'This entry can no longer be edited' using errcode = 'P0001';
  end if;
  delete from public.submission_media where id = p_media;
  return array_remove(array[m.storage_path, m.thumbnail_path], null);
end;
$$;

create or replace function public.submit_submission(p_submission uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.submissions;
  v_title text;
  v_week integer;
begin
  select * into s from public.submissions where id = p_submission and deleted_at is null for update;
  if not found or not public.owns_submission(p_submission) then
    raise exception 'Entry not found' using errcode = 'P0002';
  end if;
  if s.status not in ('draft', 'rejected') then
    raise exception 'This entry has already been submitted' using errcode = 'P0001';
  end if;
  if not public.can_submit_for_week(s.campaign_week_id, s.campaign_participant_id) then
    raise exception 'Submissions for this week are closed' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.submission_media where submission_id = s.id) then
    raise exception 'Add at least one photo or video before submitting' using errcode = 'P0001';
  end if;

  update public.submissions
     set status = 'pending_review', submitted_at = now(), rejection_reason = null
   where id = s.id;
  perform public.log_moderation(s.id, s.status, 'pending_review', null);

  select c.title, w.week_number into v_title, v_week
    from public.campaigns c join public.campaign_weeks w on w.id = s.campaign_week_id where c.id = s.campaign_id;
  perform public.emit_notification(auth.uid(), 'submission_received', 'Entry received: ' || s.title,
    'Your week ' || v_week || ' entry for ' || v_title || ' is waiting for review.',
    '/portal/submissions/' || s.id, jsonb_build_object('campaign_id', s.campaign_id, 'submission_id', s.id));
end;
$$;

create or replace function public.withdraw_submission(p_submission uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.submissions;
begin
  select * into s from public.submissions where id = p_submission and deleted_at is null for update;
  if not found or not public.owns_submission(p_submission) then
    raise exception 'Entry not found' using errcode = 'P0002';
  end if;
  if s.status not in ('draft', 'pending_review', 'rejected') then
    raise exception 'Approved entries can''t be withdrawn. Contact the campaign team' using errcode = 'P0001';
  end if;
  update public.submissions set status = 'withdrawn' where id = s.id;
  perform public.log_moderation(s.id, s.status, 'withdrawn', 'Withdrawn by participant');
end;
$$;

-- ════════════════════════════════════════════════════════════════════════════
-- Moderation (campaign staff)
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.transition_submission(p_submission uuid, p_to public.submission_status, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.submissions;
  v_user uuid;
  v_campaign text;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  select * into s from public.submissions where id = p_submission and deleted_at is null for update;
  if not found then
    raise exception 'Entry not found' using errcode = 'P0002';
  end if;
  if not public.is_campaign_staff(s.campaign_id) then
    raise exception 'You are not on this campaign''s team' using errcode = '42501';
  end if;

  -- Allowed moves: pending → approved/rejected/flagged; approved → flagged; flagged → approved/rejected.
  if not (
       (s.status = 'pending_review' and p_to in ('approved', 'rejected', 'flagged'))
    or (s.status = 'approved' and p_to = 'flagged')
    or (s.status = 'flagged' and p_to in ('approved', 'rejected'))
  ) then
    raise exception 'An entry that is % can''t be marked %', replace(s.status::text, '_', ' '), p_to
      using errcode = 'P0001';
  end if;
  if p_to in ('rejected', 'flagged') and v_reason is null then
    raise exception 'A reason is required' using errcode = '22023';
  end if;

  update public.submissions set
    status = p_to,
    rejection_reason = case when p_to = 'rejected' then v_reason else null end,
    reviewed_by = auth.uid(),
    reviewed_at = now(),
    approved_at = case when p_to = 'approved' then coalesce(approved_at, now()) else approved_at end
  where id = s.id;
  perform public.log_moderation(s.id, s.status, p_to, v_reason);

  select pa.user_id into v_user
    from public.campaign_participants cp join public.participants pa on pa.id = cp.participant_id
   where cp.id = s.campaign_participant_id;
  select title into v_campaign from public.campaigns where id = s.campaign_id;

  if p_to = 'approved' and s.status = 'pending_review' then
    perform public.emit_notification(v_user, 'submission_approved', 'Your entry is live: ' || s.title,
      'It''s now in the ' || v_campaign || ' gallery and can receive votes.',
      '/portal/submissions/' || s.id, jsonb_build_object('campaign_id', s.campaign_id, 'submission_id', s.id));
  elsif p_to = 'rejected' then
    perform public.emit_notification(v_user, 'submission_rejected', 'Your entry needs changes: ' || s.title,
      'Reason: ' || v_reason || '. You can update it and resubmit while the week is open.',
      '/portal/submissions/' || s.id, jsonb_build_object('campaign_id', s.campaign_id, 'submission_id', s.id));
  end if;
end;
$$;

create or replace function public.grant_submission_exception(
  p_week uuid, p_campaign_participant uuid, p_expires_at timestamptz, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_campaign uuid;
  v_user uuid;
begin
  select campaign_id into v_campaign from public.campaign_weeks where id = p_week;
  if v_campaign is null or not exists (
       select 1 from public.campaign_participants where id = p_campaign_participant and campaign_id = v_campaign) then
    raise exception 'Week or participant not found' using errcode = 'P0002';
  end if;
  if not public.is_campaign_admin(v_campaign) then
    raise exception 'You are not an administrator of this campaign' using errcode = '42501';
  end if;
  if p_expires_at <= now() then
    raise exception 'The extension must end in the future' using errcode = '22023';
  end if;
  insert into public.submission_exceptions (campaign_week_id, campaign_participant_id, reason, expires_at, granted_by)
  values (p_week, p_campaign_participant, btrim(p_reason), p_expires_at, auth.uid())
  on conflict (campaign_week_id, campaign_participant_id)
    do update set reason = excluded.reason, expires_at = excluded.expires_at, granted_by = excluded.granted_by;

  select pa.user_id into v_user
    from public.campaign_participants cp join public.participants pa on pa.id = cp.participant_id
   where cp.id = p_campaign_participant;
  perform public.emit_notification(v_user, 'system', 'You have extra time to submit',
    'The campaign team gave you until ' || to_char(p_expires_at at time zone 'UTC', 'DD Mon YYYY HH24:MI') || ' UTC.',
    '/portal/submit', jsonb_build_object('campaign_id', v_campaign));
  perform public.write_audit('submission.exception_granted', 'campaign_participant', p_campaign_participant, v_campaign,
                             jsonb_build_object('week', p_week, 'expires_at', p_expires_at, 'reason', p_reason));
end;
$$;

-- Week editor: add max_video_seconds (redefinition of the Phase 2 function).
create or replace function public.update_campaign_week(p_week uuid, p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.campaign_weeks := public.week_campaign_admin_check(p_week);
begin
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
    max_file_size_mb    = case when p ? 'max_file_size_mb' then (p ->> 'max_file_size_mb')::integer else max_file_size_mb end,
    max_video_seconds   = case when p ? 'max_video_seconds' then (p ->> 'max_video_seconds')::smallint else max_video_seconds end
  where id = p_week;

  perform public.write_audit('week.updated', 'campaign_week', p_week, w.campaign_id, p - 'theme_instructions');
  perform public.apply_campaign_schedule(w.campaign_id);
end;
$$;

-- Moderation queue (SECURITY INVOKER: RLS limits it to the caller's campaigns).
create or replace function public.moderation_queue(
  p_campaign uuid default null,
  p_status public.submission_status default 'pending_review',
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  submission_id uuid,
  campaign_id uuid,
  campaign_title text,
  week_number smallint,
  theme_title text,
  title text,
  caption text,
  status public.submission_status,
  rejection_reason text,
  submitted_at timestamptz,
  participant_id uuid,
  participant_number text,
  full_name text,
  media jsonb,
  total_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select s.id, s.campaign_id, c.title, w.week_number, w.theme_title, s.title, s.caption, s.status,
         s.rejection_reason, s.submitted_at, pa.id, pa.participant_number, pr.full_name,
         coalesce((select jsonb_agg(jsonb_build_object(
                     'id', m.id, 'kind', m.kind, 'storage_path', m.storage_path, 'thumbnail_path', m.thumbnail_path,
                     'mime_type', m.mime_type, 'size_bytes', m.size_bytes, 'duration_seconds', m.duration_seconds,
                     'width', m.width, 'height', m.height) order by m.sort_order)
                     from public.submission_media m where m.submission_id = s.id), '[]'::jsonb),
         count(*) over ()
    from public.submissions s
    join public.campaigns c on c.id = s.campaign_id
    join public.campaign_weeks w on w.id = s.campaign_week_id
    join public.campaign_participants cp on cp.id = s.campaign_participant_id
    join public.participants pa on pa.id = cp.participant_id
    join public.profiles pr on pr.id = pa.user_id
   where s.deleted_at is null
     and public.is_campaign_staff(s.campaign_id)
     and (p_campaign is null or s.campaign_id = p_campaign)
     and (p_status is null or s.status = p_status)
   order by s.submitted_at asc nulls last
   limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.create_submission(uuid, text, text)',
    'public.update_submission(uuid, text, text)',
    'public.remove_submission_media(uuid)',
    'public.submit_submission(uuid)',
    'public.withdraw_submission(uuid)',
    'public.transition_submission(uuid, public.submission_status, text)',
    'public.grant_submission_exception(uuid, uuid, timestamptz, text)',
    'public.moderation_queue(uuid, public.submission_status, integer, integer)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;

-- ════════════════════════════════════════════════════════════════════════════
-- Row Level Security
-- ════════════════════════════════════════════════════════════════════════════

alter table public.submissions           enable row level security;
alter table public.submission_media      enable row level security;
alter table public.moderation_logs       enable row level security;
alter table public.submission_exceptions enable row level security;

create policy submissions_select_own on public.submissions
  for select to authenticated
  using (campaign_participant_id in (
    select cp.id from public.campaign_participants cp where cp.participant_id = (select public.current_participant_id())));
create policy submissions_select_staff on public.submissions
  for select to authenticated
  using ((select public.is_campaign_staff(campaign_id)));
create policy submissions_select_public on public.submissions
  for select to anon, authenticated
  using (status = 'approved' and public.submission_is_public(id));

create policy submission_media_select on public.submission_media
  for select to anon, authenticated
  using (public.submission_is_public(submission_id));
create policy submission_media_select_own_staff on public.submission_media
  for select to authenticated
  using ((select public.owns_submission(submission_id)) or (select public.is_campaign_staff(campaign_id)));

create policy moderation_logs_select on public.moderation_logs
  for select to authenticated
  using (public.owns_submission(submission_id)
         or exists (select 1 from public.submissions s where s.id = submission_id and public.is_campaign_staff(s.campaign_id)));

create policy submission_exceptions_select on public.submission_exceptions
  for select to authenticated
  using (campaign_participant_id in (
           select cp.id from public.campaign_participants cp where cp.participant_id = (select public.current_participant_id()))
         or exists (select 1 from public.campaign_weeks w where w.id = campaign_week_id and public.is_campaign_staff(w.campaign_id)));

revoke insert, update, delete on public.submissions, public.submission_media,
                                 public.moderation_logs, public.submission_exceptions from anon, authenticated;
revoke all on public.moderation_logs, public.submission_exceptions from anon;

-- ════════════════════════════════════════════════════════════════════════════
-- Storage: private `submissions` bucket (50 MB = Supabase Free plan cap)
-- ════════════════════════════════════════════════════════════════════════════

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('submissions', 'submissions', false, 52428800,
        array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime', 'video/webm'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy submissions_objects_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'submissions' and public.can_upload_submission_object(name));
create policy submissions_objects_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'submissions' and public.can_upload_submission_object(name));
create policy submissions_objects_select on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'submissions' and public.can_read_submission_object(name));
