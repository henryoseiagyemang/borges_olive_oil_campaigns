-- ════════════════════════════════════════════════════════════════════════════
-- Phase 8 · Admin media library & bulk exports
--
-- Exports are background jobs. The request RPC plans the job (file list,
-- size) and the app's export runner builds ZIP "parts" of ≤ 45 MB each (the
-- Supabase Free plan caps stored files at 50 MB), uploads them to the private
-- `exports` bucket, and continues itself until done. Downloads use 5-minute
-- signed URLs issued after a permission check. Parts expire after 7 days.
-- ════════════════════════════════════════════════════════════════════════════

create type public.export_status as enum ('queued', 'processing', 'ready', 'failed', 'expired');

create table public.media_exports (
  id                uuid primary key default gen_random_uuid(),
  requested_by      uuid not null references public.profiles (id) on delete cascade,
  campaign_id       uuid not null references public.campaigns (id) on delete cascade,
  scope             text not null check (scope in ('campaign', 'week', 'selection')),
  campaign_week_id  uuid references public.campaign_weeks (id) on delete cascade,
  media_ids         uuid[],
  include_statuses  public.submission_status[] not null default '{approved}',
  status            public.export_status not null default 'queued',
  file_count        integer not null default 0 check (file_count >= 0),
  total_bytes       bigint not null default 0 check (total_bytes >= 0),
  parts             jsonb not null default '[]'::jsonb,
  attempts          integer not null default 0,
  lease_until       timestamptz,
  error             text,
  started_at        timestamptz,
  completed_at      timestamptz,
  expires_at        timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint media_exports_scope_chk check (
    (scope = 'week' and campaign_week_id is not null)
    or (scope = 'selection' and media_ids is not null and cardinality(media_ids) between 1 and 5000)
    or scope = 'campaign')
);
create index media_exports_campaign_idx on public.media_exports (campaign_id, created_at desc);
create index media_exports_active_idx on public.media_exports (status) where status in ('queued', 'processing');

create trigger media_exports_set_updated_at
  before update on public.media_exports
  for each row execute function public.set_updated_at();

alter table public.media_exports enable row level security;
create policy media_exports_select on public.media_exports
  for select to authenticated
  using (requested_by = (select auth.uid()) or (select public.is_campaign_admin(campaign_id)));
revoke insert, update, delete on public.media_exports from anon, authenticated;
revoke all on public.media_exports from anon;

-- ── Media library (staff; SECURITY INVOKER so RLS scopes it) ───────────────
create or replace function public.admin_media_library(
  p_campaign uuid,
  p_week uuid default null,
  p_kind public.media_kind default null,
  p_statuses public.submission_status[] default null,
  p_query text default null,
  p_limit integer default 48,
  p_offset integer default 0
)
returns table (
  media_id uuid,
  kind public.media_kind,
  storage_path text,
  thumbnail_path text,
  mime_type text,
  size_bytes bigint,
  width integer,
  height integer,
  duration_seconds numeric,
  original_filename text,
  uploaded_at timestamptz,
  submission_id uuid,
  submission_title text,
  submission_status public.submission_status,
  week_number smallint,
  participant_id uuid,
  participant_number text,
  full_name text,
  total_count bigint,
  total_bytes numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  with q as (select nullif(btrim(coalesce(p_query, '')), '') as term),
  base as (
    select m.id, m.kind, m.storage_path, m.thumbnail_path, m.mime_type, m.size_bytes, m.width, m.height,
           m.duration_seconds, m.original_filename, m.uploaded_at,
           s.id as sid, s.title, s.status, w.week_number, pa.id as pid, pa.participant_number, pr.full_name
      from public.submission_media m
      join public.submissions s on s.id = m.submission_id and s.deleted_at is null
      join public.campaign_weeks w on w.id = m.campaign_week_id
      join public.campaign_participants cp on cp.id = m.campaign_participant_id
      join public.participants pa on pa.id = cp.participant_id
      join public.profiles pr on pr.id = pa.user_id, q
     where m.campaign_id = p_campaign
       and public.is_campaign_staff(p_campaign)
       and (p_week is null or m.campaign_week_id = p_week)
       and (p_kind is null or m.kind = p_kind)
       and (p_statuses is null or s.status = any (p_statuses))
       and (q.term is null or pr.full_name ilike '%' || q.term || '%' or pa.participant_number ilike '%' || q.term || '%'
            or s.title ilike '%' || q.term || '%')
  )
  select b.id, b.kind, b.storage_path, b.thumbnail_path, b.mime_type, b.size_bytes, b.width, b.height,
         b.duration_seconds, b.original_filename, b.uploaded_at, b.sid, b.title, b.status, b.week_number,
         b.pid, b.participant_number, b.full_name,
         count(*) over (), sum(b.size_bytes) over ()
    from base b
   order by b.week_number desc, b.participant_number, b.uploaded_at
   limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0);
$$;

-- ── Export request (campaign admins / super admins) ────────────────────────
create or replace function public.request_media_export(
  p_campaign uuid,
  p_scope text,
  p_week uuid default null,
  p_media_ids uuid[] default null,
  p_statuses public.submission_status[] default '{approved}'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_count integer;
  v_bytes bigint;
begin
  if not public.is_campaign_admin(p_campaign) then
    raise exception 'Only campaign administrators can export media' using errcode = '42501';
  end if;
  if p_scope not in ('campaign', 'week', 'selection') then
    raise exception 'Unknown export scope' using errcode = '22023';
  end if;
  if p_scope = 'week' and not exists (select 1 from public.campaign_weeks where id = p_week and campaign_id = p_campaign) then
    raise exception 'Week not found in this campaign' using errcode = 'P0002';
  end if;
  if p_scope = 'selection' and (p_media_ids is null or cardinality(p_media_ids) = 0) then
    raise exception 'Select at least one file' using errcode = '22023';
  end if;
  if p_scope = 'selection' and cardinality(p_media_ids) > 5000 then
    raise exception 'Select at most 5000 files per export' using errcode = '22023';
  end if;
  if exists (select 1 from public.media_exports
              where requested_by = auth.uid() and status in ('queued', 'processing')
                and created_at > now() - interval '2 hours') then
    raise exception 'You already have an export in progress. Wait for it to finish first' using errcode = 'P0001';
  end if;

  select count(*), coalesce(sum(m.size_bytes), 0) into v_count, v_bytes
    from public.submission_media m
    join public.submissions s on s.id = m.submission_id and s.deleted_at is null
   where m.campaign_id = p_campaign
     and (p_scope <> 'week' or m.campaign_week_id = p_week)
     and (p_scope <> 'selection' or m.id = any (p_media_ids))
     and (p_scope = 'selection' or s.status = any (coalesce(p_statuses, '{approved}')));
  if v_count = 0 then
    raise exception 'There are no files to export for this choice' using errcode = 'P0001';
  end if;

  insert into public.media_exports (requested_by, campaign_id, scope, campaign_week_id, media_ids, include_statuses,
                                    file_count, total_bytes)
  values (auth.uid(), p_campaign, p_scope, case when p_scope = 'week' then p_week end,
          case when p_scope = 'selection' then p_media_ids end, coalesce(p_statuses, '{approved}'), v_count, v_bytes)
  returning id into v_id;

  perform public.write_audit('media.export_requested', 'media_export', v_id, p_campaign,
                             jsonb_build_object('scope', p_scope, 'week', p_week, 'files', v_count, 'bytes', v_bytes));
  return v_id;
end;
$$;

-- ── Runner support (service role only) ─────────────────────────────────────

-- Claims an export for processing (lease prevents two runners working on it).
create or replace function public.claim_media_export(p_export uuid, p_lease_seconds integer default 290)
returns public.media_exports
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.media_exports;
begin
  update public.media_exports
     set status = 'processing', lease_until = now() + make_interval(secs => p_lease_seconds),
         attempts = attempts + 1, started_at = coalesce(started_at, now())
   where id = p_export
     and status in ('queued', 'processing')
     and (lease_until is null or lease_until < now())
  returning * into e;
  return e; -- null when someone else holds the lease or it's finished
end;
$$;

-- File list for an export, with the names used inside the ZIPs.
create or replace function public.media_export_manifest(p_export uuid)
returns table (
  media_id uuid,
  storage_path text,
  size_bytes bigint,
  mime_type text,
  original_filename text,
  campaign_slug text,
  week_number smallint,
  theme_title text,
  participant_number text,
  full_name text,
  submission_title text,
  submission_status public.submission_status,
  uploaded_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.storage_path, m.size_bytes, m.mime_type, m.original_filename,
         c.slug::text, w.week_number, w.theme_title, pa.participant_number, pr.full_name, s.title, s.status, m.uploaded_at
    from public.media_exports e
    join public.submission_media m on m.campaign_id = e.campaign_id
    join public.submissions s on s.id = m.submission_id and s.deleted_at is null
    join public.campaigns c on c.id = m.campaign_id
    join public.campaign_weeks w on w.id = m.campaign_week_id
    join public.campaign_participants cp on cp.id = m.campaign_participant_id
    join public.participants pa on pa.id = cp.participant_id
    join public.profiles pr on pr.id = pa.user_id
   where e.id = p_export
     and (e.scope <> 'week' or m.campaign_week_id = e.campaign_week_id)
     and (e.scope <> 'selection' or m.id = any (e.media_ids))
     and (e.scope = 'selection' or s.status = any (e.include_statuses))
   order by w.week_number, pa.participant_number, m.sort_order, m.uploaded_at;
$$;

revoke execute on function public.claim_media_export(uuid, integer) from public, anon, authenticated;
revoke execute on function public.media_export_manifest(uuid) from public, anon, authenticated;
grant execute on function public.claim_media_export(uuid, integer) to service_role;
grant execute on function public.media_export_manifest(uuid) to service_role;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.admin_media_library(uuid, uuid, public.media_kind, public.submission_status[], text, integer, integer)',
    'public.request_media_export(uuid, text, uuid, uuid[], public.submission_status[])'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;

-- ── Storage: private exports bucket (server-only access) ───────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('exports', 'exports', false, 52428800, array['application/zip'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
-- No storage policies: only the service role (export runner / download signer) touches this bucket.
