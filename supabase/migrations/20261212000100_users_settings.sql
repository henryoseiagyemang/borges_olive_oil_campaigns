-- Phase 11 · Users, permissions, platform settings and the audit log viewer.
--
-- * Super-admin user directory (list + detail) across profiles, roles,
--   campaign staff assignments and participation.
-- * Staff management: edit an existing member's role / moderator permissions;
--   assignments, edits, removals and super-admin grants now notify the person.
-- * Platform settings change only through a validated, audited RPC.
-- * Audit log feed: super admins see everything, campaign admins their
--   campaigns' entries; names are resolved server-side.

-- ════════════════════════════════════════════════════════════════════════════
-- Users (super admin)
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.admin_list_users(
  p_search text default null,
  p_role   text default null,
  p_status public.account_status default null,
  p_limit  int default 25,
  p_offset int default 0
)
returns table (
  user_id uuid, full_name text, email text, avatar_path text,
  account_status public.account_status, is_super_admin boolean,
  staff_campaigns int, participant_id uuid, participant_number text,
  created_at timestamptz, total bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_q text := nullif(btrim(coalesce(p_search, '')), '');
begin
  if not public.is_super_admin() then
    raise exception 'Only super administrators can list users' using errcode = '42501';
  end if;
  if p_role is not null and p_role not in ('super_admin', 'staff', 'participant', 'none') then
    raise exception 'Unknown role filter' using errcode = '22023';
  end if;
  if v_q is not null then
    -- Match the text literally: escape LIKE wildcards.
    v_q := replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_');
  end if;

  return query
  with base as (
    select p.id, p.full_name, p.email::text as email, p.avatar_path, p.account_status, p.created_at,
           exists (select 1 from public.user_roles r where r.user_id = p.id and r.role = 'super_admin') as sa,
           (select count(*)::int from public.campaign_admins ca
              join public.campaigns c on c.id = ca.campaign_id and c.deleted_at is null
             where ca.user_id = p.id) as sc,
           pa.id as pid,
           pa.participant_number as pno
      from public.profiles p
      left join public.participants pa on pa.user_id = p.id
     where p.deleted_at is null
       and (p_status is null or p.account_status = p_status)
       and (v_q is null
            or p.full_name ilike '%' || v_q || '%'
            or p.email::text ilike '%' || v_q || '%'
            or pa.participant_number ilike '%' || v_q || '%')
  ), filtered as (
    select b.* from base b
     where p_role is null
        or (p_role = 'super_admin' and b.sa)
        or (p_role = 'staff' and b.sc > 0)
        or (p_role = 'participant' and b.pid is not null)
        or (p_role = 'none' and not b.sa and b.sc = 0 and b.pid is null)
  )
  select f.id, f.full_name, f.email, f.avatar_path, f.account_status, f.sa, f.sc, f.pid, f.pno, f.created_at,
         count(*) over ()
    from filtered f
   order by f.created_at desc, f.id
   limit least(greatest(coalesce(p_limit, 25), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

-- Everything a super admin needs on one user's page.
create or replace function public.admin_get_user(p_user uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v jsonb;
begin
  if not public.is_super_admin() then
    raise exception 'Only super administrators can view users' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'id', p.id,
    'full_name', p.full_name,
    'email', p.email::text,
    'phone', p.phone,
    'avatar_path', p.avatar_path,
    'bio', p.bio,
    'account_status', p.account_status,
    'suspended_reason', p.suspended_reason,
    'suspended_at', p.suspended_at,
    'created_at', p.created_at,
    'is_super_admin', exists (select 1 from public.user_roles r where r.user_id = p.id and r.role = 'super_admin'),
    'super_admin_count', (select count(*) from public.user_roles r where r.role = 'super_admin'),
    'staff', coalesce((
      select jsonb_agg(jsonb_build_object(
               'campaign_id', c.id, 'title', c.title, 'status', c.status,
               'role', ca.role, 'permissions', ca.permissions, 'assigned_at', ca.created_at)
             order by c.title)
        from public.campaign_admins ca
        join public.campaigns c on c.id = ca.campaign_id and c.deleted_at is null
       where ca.user_id = p.id), '[]'::jsonb),
    'participant', (
      select jsonb_build_object(
               'id', pa.id,
               'participant_number', pa.participant_number,
               'campaigns', coalesce((
                 select jsonb_agg(jsonb_build_object('campaign_id', c.id, 'title', c.title, 'status', cp.status)
                                  order by cp.joined_at desc)
                   from public.campaign_participants cp
                   join public.campaigns c on c.id = cp.campaign_id and c.deleted_at is null
                  where cp.participant_id = pa.id), '[]'::jsonb))
        from public.participants pa
       where pa.user_id = p.id)
  )
    into v
    from public.profiles p
   where p.id = p_user and p.deleted_at is null;

  if v is null then
    raise exception 'User not found' using errcode = 'P0002';
  end if;
  return v;
end;
$$;

-- ════════════════════════════════════════════════════════════════════════════
-- Global role grants (now notify the person and validate the target)
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.grant_super_admin(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inserted int;
begin
  if not public.is_super_admin() then
    raise exception 'Only super administrators can grant roles' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = p_user and deleted_at is null and account_status = 'active') then
    raise exception 'Only active accounts can become super administrators' using errcode = 'P0001';
  end if;
  insert into public.user_roles (user_id, role, granted_by)
  values (p_user, 'super_admin', auth.uid())
  on conflict (user_id, role) do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return;
  end if;
  perform public.write_audit('role.granted', 'profile', p_user, null, jsonb_build_object('role', 'super_admin'));
  perform public.emit_notification(p_user, 'system', 'You''re now a super administrator',
    'You can manage every campaign, user and platform setting.', '/admin');
end;
$$;

create or replace function public.revoke_super_admin(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted int;
begin
  if not public.is_super_admin() then
    raise exception 'Only super administrators can revoke roles' using errcode = '42501';
  end if;
  -- Serialise concurrent revokes so two admins can't remove each other at once.
  perform pg_advisory_xact_lock(hashtext('super_admin_roles'));
  if (select count(*) from public.user_roles where role = 'super_admin') <= 1
     and exists (select 1 from public.user_roles where user_id = p_user and role = 'super_admin') then
    raise exception 'Cannot remove the last super administrator' using errcode = 'P0001';
  end if;
  delete from public.user_roles where user_id = p_user and role = 'super_admin';
  get diagnostics v_deleted = row_count;
  if v_deleted = 0 then
    return;
  end if;
  perform public.write_audit('role.revoked', 'profile', p_user, null, jsonb_build_object('role', 'super_admin'));
  perform public.emit_notification(p_user, 'system', 'Your super administrator access was removed',
    'Any campaign roles you hold are unchanged.', null);
end;
$$;

-- ════════════════════════════════════════════════════════════════════════════
-- Campaign staff
-- ════════════════════════════════════════════════════════════════════════════

-- Only `can_edit_voting` is meaningful, and only for moderators
-- (campaign admins can always edit voting).
create or replace function public.normalize_staff_permissions(p_role public.campaign_role, p jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case when p_role = 'moderator' and coalesce(p ->> 'can_edit_voting', '') = 'true'
              then '{"can_edit_voting": true}'::jsonb
              else '{}'::jsonb end;
$$;

create or replace function public.staff_role_label(p_role public.campaign_role, p_permissions jsonb)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_role = 'campaign_admin' then 'campaign admin'
              when coalesce(p_permissions ->> 'can_edit_voting', '') = 'true' then 'moderator (can edit voting)'
              else 'moderator' end;
$$;

create or replace function public.assign_campaign_staff(
  p_campaign uuid, p_email text, p_role public.campaign_role, p_permissions jsonb default '{}'::jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_title text;
  v_perms jsonb := public.normalize_staff_permissions(p_role, p_permissions);
  v_old record;
begin
  if not public.is_super_admin() then
    raise exception 'Only super administrators can assign campaign staff' using errcode = '42501';
  end if;
  select title into v_title from public.campaigns where id = p_campaign and deleted_at is null;
  if v_title is null then
    raise exception 'Campaign not found' using errcode = 'P0002';
  end if;
  select id into v_user from public.profiles
   where email = btrim(p_email)::extensions.citext and deleted_at is null;
  if v_user is null then
    raise exception 'No account uses %. They need to sign in once with Google first', p_email using errcode = 'P0002';
  end if;

  select role, permissions into v_old from public.campaign_admins where campaign_id = p_campaign and user_id = v_user;

  insert into public.campaign_admins (campaign_id, user_id, role, permissions, assigned_by)
  values (p_campaign, v_user, p_role, v_perms, auth.uid())
  on conflict (campaign_id, user_id)
    do update set role = excluded.role, permissions = excluded.permissions, assigned_by = excluded.assigned_by;

  if v_old is null or v_old.role <> p_role or v_old.permissions <> v_perms then
    perform public.write_audit(case when v_old is null then 'staff.assigned' else 'staff.updated' end,
                               'campaign', p_campaign, p_campaign,
                               jsonb_build_object('user', v_user, 'role', p_role, 'permissions', v_perms));
    perform public.emit_notification(v_user, 'system',
      case when v_old is null then 'You''ve been added to ' || v_title
           else 'Your role on ' || v_title || ' changed' end,
      'You''re now a ' || public.staff_role_label(p_role, v_perms) || ' for this campaign.',
      '/admin/campaigns/' || p_campaign);
  end if;
  return v_user;
end;
$$;

create or replace function public.update_campaign_staff(
  p_campaign uuid, p_user uuid, p_role public.campaign_role, p_can_edit_voting boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old record;
  v_title text;
  v_perms jsonb := public.normalize_staff_permissions(p_role, jsonb_build_object('can_edit_voting', coalesce(p_can_edit_voting, false)));
begin
  if not public.is_super_admin() then
    raise exception 'Only super administrators can change campaign staff' using errcode = '42501';
  end if;
  select ca.role, ca.permissions into v_old
    from public.campaign_admins ca
   where ca.campaign_id = p_campaign and ca.user_id = p_user
     for update;
  if v_old is null then
    raise exception 'That person isn''t on this campaign''s staff' using errcode = 'P0002';
  end if;
  if v_old.role = p_role and v_old.permissions = v_perms then
    return;
  end if;

  update public.campaign_admins
     set role = p_role, permissions = v_perms, assigned_by = auth.uid()
   where campaign_id = p_campaign and user_id = p_user;

  select title into v_title from public.campaigns where id = p_campaign;
  perform public.write_audit('staff.updated', 'campaign', p_campaign, p_campaign,
    jsonb_build_object('user', p_user,
                       'from', jsonb_build_object('role', v_old.role, 'permissions', v_old.permissions),
                       'role', p_role, 'permissions', v_perms));
  perform public.emit_notification(p_user, 'system', 'Your role on ' || v_title || ' changed',
    'You''re now a ' || public.staff_role_label(p_role, v_perms) || ' for this campaign.',
    '/admin/campaigns/' || p_campaign);
end;
$$;

create or replace function public.remove_campaign_staff(p_campaign uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted int;
  v_title text;
begin
  if not public.is_super_admin() then
    raise exception 'Only super administrators can remove campaign staff' using errcode = '42501';
  end if;
  delete from public.campaign_admins where campaign_id = p_campaign and user_id = p_user;
  get diagnostics v_deleted = row_count;
  if v_deleted = 0 then
    return;
  end if;
  select title into v_title from public.campaigns where id = p_campaign;
  perform public.write_audit('staff.removed', 'campaign', p_campaign, p_campaign, jsonb_build_object('user', p_user));
  perform public.emit_notification(p_user, 'system', 'You''ve been removed from ' || coalesce(v_title, 'a campaign'),
    'You no longer have staff access to this campaign.', null);
end;
$$;

-- ════════════════════════════════════════════════════════════════════════════
-- Platform settings: one validated, audited write path
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.update_platform_setting(p_key text, p_value jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb;
  v_value jsonb := coalesce(p_value, 'null'::jsonb);
  v_text text;
begin
  if not public.is_super_admin() then
    raise exception 'Only super administrators can change platform settings' using errcode = '42501';
  end if;
  select value into v_old from public.platform_settings where key = p_key for update;
  if not found then
    raise exception 'Unknown setting' using errcode = 'P0002';
  end if;

  case p_key
    when 'support_email' then
      v_text := btrim(coalesce(v_value #>> '{}', ''));
      if jsonb_typeof(v_value) <> 'string' or char_length(v_text) > 254
         or v_text !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
        raise exception 'Enter a valid email address' using errcode = '22023';
      end if;
      v_value := to_jsonb(lower(v_text));
    when 'default_timezone' then
      v_text := btrim(coalesce(v_value #>> '{}', ''));
      if jsonb_typeof(v_value) <> 'string'
         or not exists (select 1 from pg_catalog.pg_timezone_names where name = v_text) then
        raise exception 'Choose a valid time zone' using errcode = '22023';
      end if;
      v_value := to_jsonb(v_text);
    when 'maintenance_banner' then
      if jsonb_typeof(v_value) = 'null' then
        v_value := 'null'::jsonb;
      elsif jsonb_typeof(v_value) <> 'string' then
        raise exception 'The banner must be text' using errcode = '22023';
      else
        v_text := btrim(v_value #>> '{}');
        if char_length(v_text) > 200 then
          raise exception 'Keep the banner under 200 characters' using errcode = '22023';
        end if;
        v_value := case when v_text = '' then 'null'::jsonb else to_jsonb(v_text) end;
      end if;
    else
      -- e.g. notification_channels: tied to deployed delivery workers.
      raise exception 'This setting is managed by the deployment and can''t be changed here' using errcode = '42501';
  end case;

  if v_value is distinct from v_old then
    update public.platform_settings set value = v_value, updated_by = auth.uid() where key = p_key;
    perform public.write_audit('setting.updated', 'platform_setting', null, null,
                               jsonb_build_object('key', p_key, 'from', v_old, 'to', v_value));
  end if;
  return v_value;
end;
$$;

-- Writes go through the RPC only (validation + audit).
drop policy if exists platform_settings_write on public.platform_settings;
revoke update on public.platform_settings from authenticated;

-- ════════════════════════════════════════════════════════════════════════════
-- Audit log viewer
-- ════════════════════════════════════════════════════════════════════════════

create index if not exists audit_logs_created_idx on public.audit_logs (created_at desc, id desc);
create index if not exists audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);

-- Keyset-paginated feed. Super admins: everything. Campaign admins: entries for
-- campaigns they administer. Everyone else: nothing. `p_action` is an exact
-- action ("staff.assigned") or a category ("staff").
create or replace function public.list_audit_logs(
  p_campaign  uuid default null,
  p_action    text default null,
  p_subject   uuid default null,
  p_actor     uuid default null,
  p_before    timestamptz default null,
  p_before_id uuid default null,
  p_limit     int default 50
)
returns table (
  id uuid, created_at timestamptz, action text, entity_type text, entity_id uuid,
  campaign_id uuid, campaign_title text,
  actor_id uuid, actor_name text, actor_email text,
  subject_id uuid, subject_name text,
  diff jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_super boolean := public.is_super_admin();
begin
  if p_action is not null and p_action !~ '^[a-z_]+(\.[a-z_]+)?$' then
    raise exception 'Invalid action filter' using errcode = '22023';
  end if;

  return query
  with scoped as (
    select a.*
      from public.audit_logs a
     where (v_super or (a.campaign_id is not null and public.is_campaign_admin(a.campaign_id)))
       and (p_campaign is null or a.campaign_id = p_campaign)
       and (p_action is null or a.action = p_action or a.action like p_action || '.%')
       and (p_actor is null or a.actor_id = p_actor)
       and (p_before is null or (a.created_at, a.id) < (p_before, coalesce(p_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
  ), resolved as (
    select s.*,
           coalesce(
             case s.entity_type
               when 'profile' then s.entity_id
               when 'participant' then (select pa.user_id from public.participants pa where pa.id = s.entity_id)
               when 'campaign_participant' then (
                 select pa.user_id from public.campaign_participants cp
                   join public.participants pa on pa.id = cp.participant_id
                  where cp.id = s.entity_id)
             end,
             public.try_uuid(s.diff ->> 'user')) as subject
      from scoped s
  )
  select r.id, r.created_at, r.action, r.entity_type, r.entity_id,
         r.campaign_id, c.title,
         r.actor_id, ap.full_name, case when v_super then ap.email::text end,
         r.subject, sp.full_name,
         r.diff
    from resolved r
    left join public.campaigns c on c.id = r.campaign_id
    left join public.profiles ap on ap.id = r.actor_id
    left join public.profiles sp on sp.id = r.subject
   where (p_subject is null or r.subject = p_subject or r.actor_id = p_subject)
   order by r.created_at desc, r.id desc
   limit least(greatest(coalesce(p_limit, 50), 1), 100);
end;
$$;

-- ── Grants ─────────────────────────────────────────────────────────────────
revoke execute on function public.admin_list_users(text, text, public.account_status, int, int) from public, anon;
revoke execute on function public.admin_get_user(uuid) from public, anon;
revoke execute on function public.update_campaign_staff(uuid, uuid, public.campaign_role, boolean) from public, anon;
revoke execute on function public.update_platform_setting(text, jsonb) from public, anon;
revoke execute on function public.list_audit_logs(uuid, text, uuid, uuid, timestamptz, uuid, int) from public, anon;
revoke execute on function public.normalize_staff_permissions(public.campaign_role, jsonb) from public, anon;
revoke execute on function public.staff_role_label(public.campaign_role, jsonb) from public, anon;
grant execute on function public.admin_list_users(text, text, public.account_status, int, int) to authenticated;
grant execute on function public.admin_get_user(uuid) to authenticated;
grant execute on function public.update_campaign_staff(uuid, uuid, public.campaign_role, boolean) to authenticated;
grant execute on function public.update_platform_setting(text, jsonb) to authenticated;
grant execute on function public.list_audit_logs(uuid, text, uuid, uuid, timestamptz, uuid, int) to authenticated;
