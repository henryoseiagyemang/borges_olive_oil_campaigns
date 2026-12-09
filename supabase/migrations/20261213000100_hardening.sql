-- Phase 12 · Hardening.
-- Trigger functions are only ever invoked by their triggers; API roles have no
-- reason to hold EXECUTE on them (flagged by the Supabase security advisor).
revoke execute on function public.set_updated_at() from public, anon, authenticated;
revoke execute on function public.sync_campaign_schedule() from public, anon, authenticated;
revoke execute on function public.guard_avatar_path() from public, anon, authenticated;

-- TRUNCATE bypasses RLS. The Data API can't issue it, but API roles should
-- never hold it (Supabase's default grants include it). Also stop granting it
-- on tables created later by this role.
revoke truncate on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke truncate on tables from anon, authenticated;

-- campaign_admins has no anon policy (anon already sees zero rows); drop the
-- grant too, so a future permissive policy can't expose staff assignments.
revoke all on public.campaign_admins from anon;
