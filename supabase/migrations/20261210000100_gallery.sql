-- ════════════════════════════════════════════════════════════════════════════
-- Phase 5 · Public gallery & participant profiles
-- Read-only SECURITY DEFINER functions that expose ONLY public-safe fields
-- (display name, avatar, participant number, bio; never email/phone) for
-- approved entries in public campaigns. Media files themselves are served by
-- the app's /media/{id} route via short-lived signed URLs (storage RLS).
-- ════════════════════════════════════════════════════════════════════════════

-- Gallery page (newest approved first), keyset-paginated on (approved_at, id).
create or replace function public.public_gallery(
  p_campaign uuid,
  p_week uuid default null,
  p_kind public.media_kind default null,
  p_query text default null,
  p_before_at timestamptz default null,
  p_before_id uuid default null,
  p_limit integer default 24
)
returns table (
  submission_id uuid,
  campaign_week_id uuid,
  week_number smallint,
  theme_title text,
  title text,
  caption text,
  approved_at timestamptz,
  participant_number text,
  full_name text,
  avatar_path text,
  cover_media_id uuid,
  cover_kind public.media_kind,
  cover_width integer,
  cover_height integer,
  media_count integer,
  video_count integer
)
language sql
stable
security definer
set search_path = ''
as $$
  with q as (select nullif(btrim(coalesce(p_query, '')), '') as term)
  select s.id, s.campaign_week_id, w.week_number, w.theme_title, s.title, s.caption, s.approved_at,
         pa.participant_number, pr.full_name, pr.avatar_path,
         cover.id, cover.kind, cover.width, cover.height,
         (select count(*)::integer from public.submission_media m where m.submission_id = s.id),
         (select count(*)::integer from public.submission_media m where m.submission_id = s.id and m.kind = 'video')
    from public.submissions s
    join public.campaigns c on c.id = s.campaign_id
    join public.campaign_weeks w on w.id = s.campaign_week_id
    join public.campaign_participants cp on cp.id = s.campaign_participant_id
    join public.participants pa on pa.id = cp.participant_id
    join public.profiles pr on pr.id = pa.user_id
    cross join q
    cross join lateral (
      select m.id, m.kind, m.width, m.height
        from public.submission_media m
       where m.submission_id = s.id
         and (p_kind is null or m.kind = p_kind)
       order by m.sort_order
       limit 1
    ) cover
   where s.campaign_id = p_campaign
     and s.status = 'approved' and s.deleted_at is null
     and cp.status = 'active'
     and c.deleted_at is null and public.campaign_is_public(c.status)
     and (p_week is null or s.campaign_week_id = p_week)
     and (q.term is null
          or pr.full_name ilike '%' || q.term || '%'
          or pa.participant_number ilike '%' || q.term || '%'
          or s.title ilike '%' || q.term || '%')
     and (p_before_at is null or (s.approved_at, s.id) < (p_before_at, p_before_id))
   order by s.approved_at desc, s.id desc
   limit least(greatest(p_limit, 1), 60);
$$;

-- One public entry with its media list and context.
create or replace function public.public_entry(p_submission uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', s.id,
    'title', s.title,
    'caption', s.caption,
    'approved_at', s.approved_at,
    'campaign', jsonb_build_object('id', c.id, 'title', c.title, 'slug', c.slug, 'timezone', c.timezone, 'status', c.status),
    'week', jsonb_build_object('id', w.id, 'week_number', w.week_number, 'theme_title', w.theme_title, 'status', w.status),
    'participant', jsonb_build_object(
      'participant_number', pa.participant_number, 'full_name', pr.full_name, 'avatar_path', pr.avatar_path),
    'media', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', m.id, 'kind', m.kind, 'width', m.width, 'height', m.height,
               'duration_seconds', m.duration_seconds, 'alt_text', m.alt_text, 'mime_type', m.mime_type)
             order by m.sort_order)
        from public.submission_media m where m.submission_id = s.id), '[]'::jsonb)
  )
    from public.submissions s
    join public.campaigns c on c.id = s.campaign_id
    join public.campaign_weeks w on w.id = s.campaign_week_id
    join public.campaign_participants cp on cp.id = s.campaign_participant_id
    join public.participants pa on pa.id = cp.participant_id
    join public.profiles pr on pr.id = pa.user_id
   where s.id = p_submission and public.submission_is_public(s.id);
$$;

-- Public participant profile: only participants with at least one active
-- participation in a public campaign are visible.
create or replace function public.public_participant(p_number text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'participant_number', pa.participant_number,
    'full_name', pr.full_name,
    'avatar_path', pr.avatar_path,
    'bio', pr.bio,
    'registered_at', pa.registered_at,
    'campaigns', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title, 'slug', c.slug, 'status', c.status)
                       order by cp.joined_at desc)
        from public.campaign_participants cp
        join public.campaigns c on c.id = cp.campaign_id
       where cp.participant_id = pa.id and cp.status = 'active'
         and c.deleted_at is null and public.campaign_is_public(c.status)), '[]'::jsonb),
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id, 'title', s.title, 'approved_at', s.approved_at,
               'campaign_title', c.title, 'campaign_slug', c.slug,
               'week_number', w.week_number, 'theme_title', w.theme_title,
               'cover_media_id', (select m.id from public.submission_media m where m.submission_id = s.id order by m.sort_order limit 1),
               'cover_kind', (select m.kind from public.submission_media m where m.submission_id = s.id order by m.sort_order limit 1),
               'media_count', (select count(*) from public.submission_media m where m.submission_id = s.id))
             order by s.approved_at desc)
        from public.submissions s
        join public.campaign_participants cp on cp.id = s.campaign_participant_id
        join public.campaigns c on c.id = s.campaign_id
        join public.campaign_weeks w on w.id = s.campaign_week_id
       where cp.participant_id = pa.id and public.submission_is_public(s.id)), '[]'::jsonb)
  )
    from public.participants pa
    join public.profiles pr on pr.id = pa.user_id
   where upper(pa.participant_number) = upper(btrim(p_number))
     and pr.account_status = 'active' and pr.deleted_at is null
     and exists (
       select 1 from public.campaign_participants cp
         join public.campaigns c on c.id = cp.campaign_id
        where cp.participant_id = pa.id and cp.status = 'active'
          and c.deleted_at is null and public.campaign_is_public(c.status));
$$;

-- Media lookup for the /media/{id} route: storage paths for PUBLIC entries only.
create or replace function public.public_media_object(p_media uuid)
returns table (storage_path text, thumbnail_path text, mime_type text, kind public.media_kind)
language sql
stable
security definer
set search_path = ''
as $$
  select m.storage_path, m.thumbnail_path, m.mime_type, m.kind
    from public.submission_media m
   where m.id = p_media and public.submission_is_public(m.submission_id);
$$;

grant execute on function public.public_gallery(uuid, uuid, public.media_kind, text, timestamptz, uuid, integer) to anon, authenticated;
grant execute on function public.public_entry(uuid) to anon, authenticated;
grant execute on function public.public_participant(text) to anon, authenticated;
grant execute on function public.public_media_object(uuid) to anon, authenticated;

create index if not exists submissions_public_gallery_idx
  on public.submissions (campaign_id, approved_at desc, id desc)
  where status = 'approved' and deleted_at is null;
