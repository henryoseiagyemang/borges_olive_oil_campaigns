-- ════════════════════════════════════════════════════════════════════════════
-- Phase 1 · Foundation
-- Profiles, global roles, platform settings, audit log, notifications core,
-- scheduler dedupe table and authorisation helpers.
-- Conventions: see docs/02-database.md
-- ════════════════════════════════════════════════════════════════════════════

create extension if not exists citext with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- ── Enums ──────────────────────────────────────────────────────────────────
create type public.app_role as enum ('super_admin');
create type public.account_status as enum ('active', 'suspended');
create type public.notification_channel as enum ('in_app', 'email', 'sms');
create type public.delivery_status as enum ('pending', 'sent', 'failed', 'skipped');

-- ── Shared trigger: updated_at ─────────────────────────────────────────────
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ── profiles ───────────────────────────────────────────────────────────────
create table public.profiles (
  id                 uuid primary key references auth.users (id) on delete cascade,
  email              extensions.citext not null unique,
  full_name          text not null check (char_length(btrim(full_name)) between 2 and 120),
  phone              text check (phone is null or phone ~ '^\+?[0-9 ()-]{7,20}$'),
  avatar_path        text,
  bio                text check (bio is null or char_length(bio) <= 500),
  account_status     public.account_status not null default 'active',
  suspended_reason   text,
  suspended_at       timestamptz,
  email_verified_at  timestamptz,
  last_seen_at       timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  deleted_at         timestamptz,
  constraint profiles_suspension_reason_chk
    check (account_status = 'active' or suspended_reason is not null)
);

create index profiles_full_name_trgm_idx on public.profiles using gin (full_name extensions.gin_trgm_ops);
create index profiles_status_idx on public.profiles (account_status) where deleted_at is null;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ── user_roles (global roles) ──────────────────────────────────────────────
create table public.user_roles (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  role        public.app_role not null,
  granted_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (user_id, role)
);

-- ── platform_settings ──────────────────────────────────────────────────────
create table public.platform_settings (
  key         text primary key check (key ~ '^[a-z][a-z0-9_]{1,63}$'),
  value       jsonb not null,
  is_public   boolean not null default false,
  description text,
  updated_by  uuid references public.profiles (id) on delete set null,
  updated_at  timestamptz not null default now()
);

create trigger platform_settings_set_updated_at
  before update on public.platform_settings
  for each row execute function public.set_updated_at();

insert into public.platform_settings (key, value, is_public, description) values
  ('support_email',         '"support@example.com"'::jsonb, true,  'Shown in the footer and in emails'),
  ('default_timezone',      '"UTC"'::jsonb,                 true,  'Default IANA time zone for new campaigns'),
  ('maintenance_banner',    'null'::jsonb,                  true,  'Optional banner text shown across the site'),
  ('notification_channels', '["in_app"]'::jsonb,            false, 'Channels with an active delivery worker');

-- ── audit_logs (append-only) ───────────────────────────────────────────────
create table public.audit_logs (
  id           uuid primary key default gen_random_uuid(),
  actor_id     uuid references public.profiles (id) on delete set null,
  action       text not null,
  entity_type  text not null,
  entity_id    uuid,
  campaign_id  uuid, -- FK added in the campaigns migration
  diff         jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);

create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);
create index audit_logs_campaign_idx on public.audit_logs (campaign_id, created_at desc);

-- ── notifications ──────────────────────────────────────────────────────────
create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  type        text not null check (type in (
                'campaign_published', 'registration_opened', 'week_published',
                'submission_received', 'submission_approved', 'submission_rejected',
                'submission_deadline_soon', 'voting_opened', 'voting_closing_soon',
                'campaign_completed', 'final_leaderboard', 'export_ready', 'system')),
  title       text not null,
  body        text not null default '',
  link        text,
  data        jsonb not null default '{}'::jsonb,
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);

create index notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index notifications_user_unread_idx on public.notifications (user_id) where read_at is null;

create table public.notification_preferences (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  type        text not null,
  channel     public.notification_channel not null,
  enabled     boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, type, channel)
);

create trigger notification_preferences_set_updated_at
  before update on public.notification_preferences
  for each row execute function public.set_updated_at();

create table public.notification_deliveries (
  id               uuid primary key default gen_random_uuid(),
  notification_id  uuid not null references public.notifications (id) on delete cascade,
  channel          public.notification_channel not null,
  status           public.delivery_status not null default 'pending',
  attempts         integer not null default 0 check (attempts >= 0),
  last_error       text,
  sent_at          timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (notification_id, channel)
);

create index notification_deliveries_pending_idx
  on public.notification_deliveries (channel, created_at) where status = 'pending';

create trigger notification_deliveries_set_updated_at
  before update on public.notification_deliveries
  for each row execute function public.set_updated_at();

-- ── scheduler_events (idempotency keys for scheduled side effects) ─────────
create table public.scheduler_events (
  dedupe_key  text primary key,
  created_at  timestamptz not null default now()
);

-- ════════════════════════════════════════════════════════════════════════════
-- Authorisation helpers
-- SECURITY DEFINER so they can read role tables regardless of the caller's RLS;
-- they only ever answer questions about auth.uid() (or an explicit user id for
-- service-role callers) and expose no data.
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.is_super_admin(p_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles r
    join public.profiles p on p.id = r.user_id
    where r.user_id = p_user
      and r.role = 'super_admin'
      and p.account_status = 'active'
      and p.deleted_at is null
  );
$$;

create or replace function public.is_active_user(p_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = p_user and p.account_status = 'active' and p.deleted_at is null
  );
$$;

-- Redefined in the campaigns migration to include campaign-scoped staff.
create or replace function public.is_staff(p_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_super_admin(p_user);
$$;

revoke execute on function public.is_super_admin(uuid) from public, anon;
revoke execute on function public.is_active_user(uuid) from public, anon;
revoke execute on function public.is_staff(uuid) from public, anon;
grant execute on function public.is_super_admin(uuid) to authenticated, service_role;
grant execute on function public.is_active_user(uuid) to authenticated, service_role;
grant execute on function public.is_staff(uuid) to authenticated, service_role;

-- ════════════════════════════════════════════════════════════════════════════
-- Auth → profile sync
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  v_name := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');
  if v_name is null or char_length(v_name) < 2 then
    v_name := split_part(new.email, '@', 1);
    if char_length(v_name) < 2 then
      v_name := 'Member';
    end if;
  end if;

  insert into public.profiles (id, email, full_name, email_verified_at)
  values (new.id, new.email, left(v_name, 120), new.email_confirmed_at);

  return new;
end;
$$;

create or replace function public.handle_user_updated()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
     set email = new.email,
         email_verified_at = new.email_confirmed_at
   where id = new.id
     and (email is distinct from new.email
          or email_verified_at is distinct from new.email_confirmed_at);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create trigger on_auth_user_updated
  after update of email, email_confirmed_at on auth.users
  for each row execute function public.handle_user_updated();

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.handle_user_updated() from public, anon, authenticated;

-- ════════════════════════════════════════════════════════════════════════════
-- Audit + notification emitters (called by other definer functions)
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.write_audit(
  p_action text,
  p_entity_type text,
  p_entity_id uuid,
  p_campaign_id uuid default null,
  p_diff jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, campaign_id, diff)
  values (auth.uid(), p_action, p_entity_type, p_entity_id, p_campaign_id, coalesce(p_diff, '{}'::jsonb));
$$;

create or replace function public.emit_notification(
  p_user uuid,
  p_type text,
  p_title text,
  p_body text default '',
  p_link text default null,
  p_data jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_channels jsonb;
  v_channel public.notification_channel;
begin
  -- In-app is skipped only when the user explicitly disabled this type.
  if exists (
    select 1 from public.notification_preferences np
    where np.user_id = p_user and np.type = p_type
      and np.channel = 'in_app' and np.enabled = false
  ) then
    return null;
  end if;

  insert into public.notifications (user_id, type, title, body, link, data)
  values (p_user, p_type, p_title, coalesce(p_body, ''), p_link, coalesce(p_data, '{}'::jsonb))
  returning id into v_id;

  insert into public.notification_deliveries (notification_id, channel, status, sent_at)
  values (v_id, 'in_app', 'sent', now());

  -- Outbox rows for channels that have a delivery worker configured.
  select value into v_channels from public.platform_settings where key = 'notification_channels';
  for v_channel in
    select c::public.notification_channel
    from jsonb_array_elements_text(coalesce(v_channels, '[]'::jsonb)) as c
    where c in ('email', 'sms')
  loop
    if not exists (
      select 1 from public.notification_preferences np
      where np.user_id = p_user and np.type = p_type
        and np.channel = v_channel and np.enabled = false
    ) then
      insert into public.notification_deliveries (notification_id, channel) values (v_id, v_channel);
    end if;
  end loop;

  return v_id;
end;
$$;

revoke execute on function public.write_audit(text, text, uuid, uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.emit_notification(uuid, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.emit_notification(uuid, text, text, text, text, jsonb) to service_role;

-- ════════════════════════════════════════════════════════════════════════════
-- Role management RPCs (super admin only)
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.grant_super_admin(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_super_admin() then
    raise exception 'Only super administrators can grant roles' using errcode = '42501';
  end if;
  insert into public.user_roles (user_id, role, granted_by)
  values (p_user, 'super_admin', auth.uid())
  on conflict (user_id, role) do nothing;
  perform public.write_audit('role.granted', 'profile', p_user, null, jsonb_build_object('role', 'super_admin'));
end;
$$;

create or replace function public.revoke_super_admin(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_super_admin() then
    raise exception 'Only super administrators can revoke roles' using errcode = '42501';
  end if;
  if (select count(*) from public.user_roles where role = 'super_admin') <= 1
     and exists (select 1 from public.user_roles where user_id = p_user and role = 'super_admin') then
    raise exception 'Cannot remove the last super administrator' using errcode = 'P0001';
  end if;
  delete from public.user_roles where user_id = p_user and role = 'super_admin';
  perform public.write_audit('role.revoked', 'profile', p_user, null, jsonb_build_object('role', 'super_admin'));
end;
$$;

create or replace function public.set_account_status(p_user uuid, p_status public.account_status, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_super_admin() then
    raise exception 'Only super administrators can change account status' using errcode = '42501';
  end if;
  if p_user = auth.uid() then
    raise exception 'You cannot change your own account status' using errcode = 'P0001';
  end if;
  if p_status = 'suspended' and nullif(btrim(coalesce(p_reason, '')), '') is null then
    raise exception 'A reason is required to suspend an account' using errcode = '22023';
  end if;

  update public.profiles
     set account_status   = p_status,
         suspended_reason = case when p_status = 'suspended' then p_reason end,
         suspended_at     = case when p_status = 'suspended' then now() end
   where id = p_user;

  perform public.write_audit('account.' || p_status::text, 'profile', p_user, null,
                             jsonb_build_object('reason', p_reason));
end;
$$;

-- Bootstrap for a fresh environment: callable only by the service role / SQL editor.
create or replace function public.bootstrap_super_admin(p_email text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  select id into v_user from public.profiles where email = p_email::extensions.citext;
  if v_user is null then
    raise exception 'No profile with email %', p_email using errcode = 'P0002';
  end if;
  insert into public.user_roles (user_id, role) values (v_user, 'super_admin')
  on conflict (user_id, role) do nothing;
  return v_user;
end;
$$;

revoke execute on function public.grant_super_admin(uuid) from public, anon;
revoke execute on function public.revoke_super_admin(uuid) from public, anon;
revoke execute on function public.set_account_status(uuid, public.account_status, text) from public, anon;
revoke execute on function public.bootstrap_super_admin(text) from public, anon, authenticated;
grant execute on function public.grant_super_admin(uuid) to authenticated;
grant execute on function public.revoke_super_admin(uuid) to authenticated;
grant execute on function public.set_account_status(uuid, public.account_status, text) to authenticated;
grant execute on function public.bootstrap_super_admin(text) to service_role;

-- Marks notifications read for the caller (all, or a given list).
create or replace function public.mark_notifications_read(p_ids uuid[] default null)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.notifications
     set read_at = now()
   where user_id = auth.uid()
     and read_at is null
     and (p_ids is null or id = any (p_ids));
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.mark_notifications_read(uuid[]) from public, anon;
grant execute on function public.mark_notifications_read(uuid[]) to authenticated;

-- ════════════════════════════════════════════════════════════════════════════
-- Row Level Security
-- ════════════════════════════════════════════════════════════════════════════

alter table public.profiles                 enable row level security;
alter table public.user_roles               enable row level security;
alter table public.platform_settings        enable row level security;
alter table public.audit_logs               enable row level security;
alter table public.notifications            enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.notification_deliveries  enable row level security;
alter table public.scheduler_events         enable row level security;

-- profiles: own row + super admin. Users may edit only their personal fields.
create policy profiles_select_own on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_super_admin()));

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) and deleted_at is null)
  with check (id = (select auth.uid()));

revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (full_name, phone, avatar_path, bio, last_seen_at) on public.profiles to authenticated;

-- user_roles: read own; writes only through RPCs.
create policy user_roles_select on public.user_roles
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_super_admin()));
revoke insert, update, delete on public.user_roles from anon, authenticated;

-- platform_settings: public keys readable by all; writes by super admin.
create policy platform_settings_select_public on public.platform_settings
  for select to anon
  using (is_public);
create policy platform_settings_select on public.platform_settings
  for select to authenticated
  using (is_public or (select public.is_super_admin()));
create policy platform_settings_write on public.platform_settings
  for update to authenticated
  using ((select public.is_super_admin()))
  with check ((select public.is_super_admin()));
revoke insert, delete on public.platform_settings from anon, authenticated;
revoke update on public.platform_settings from anon;

-- audit_logs: super admin read (campaign staff added in the campaigns migration).
create policy audit_logs_select on public.audit_logs
  for select to authenticated
  using ((select public.is_super_admin()));
revoke insert, update, delete on public.audit_logs from anon, authenticated;

-- notifications: own only; only read_at is updatable.
create policy notifications_select_own on public.notifications
  for select to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_update_own on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
revoke insert, update, delete on public.notifications from anon, authenticated;
grant update (read_at) on public.notifications to authenticated;

-- notification_preferences: full control of own rows.
create policy notification_preferences_own on public.notification_preferences
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
revoke all on public.notification_preferences from anon;

-- notification_deliveries: super admin read only.
create policy notification_deliveries_select on public.notification_deliveries
  for select to authenticated
  using ((select public.is_super_admin()));
revoke insert, update, delete on public.notification_deliveries from anon, authenticated;

-- scheduler_events: internal (no policies → deny all for API roles).
revoke all on public.scheduler_events from anon, authenticated;

-- Anonymous users get nothing on private tables.
revoke all on public.profiles, public.user_roles, public.audit_logs,
              public.notifications, public.notification_deliveries from anon;

-- Realtime: the notification bell listens for inserts on own rows.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end;
$$;
