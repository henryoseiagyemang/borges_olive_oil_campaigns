-- ════════════════════════════════════════════════════════════════════════════
-- Phase 9 · Notifications
-- Scheduled reminders (deadline / voting closing soon), notification
-- preference helpers, and housekeeping of old read notifications.
-- ════════════════════════════════════════════════════════════════════════════

-- Sends each reminder once per week (scheduler_events dedupe), only to the people it concerns.
create or replace function public.send_scheduled_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  w record;
  v_user uuid;
  v_sent integer := 0;
begin
  -- Submission deadline within 24 h → active participants who haven't submitted for that week.
  for w in
    select wk.id, wk.week_number, wk.theme_title, wk.submission_deadline, c.id as campaign_id, c.title, c.slug
      from public.campaign_weeks wk
      join public.campaigns c on c.id = wk.campaign_id
     where c.deleted_at is null and c.status = 'active' and wk.status = 'open'
       and wk.submission_deadline > now() and wk.submission_deadline <= now() + interval '24 hours'
  loop
    insert into public.scheduler_events (dedupe_key) values ('deadline_soon:' || w.id) on conflict do nothing;
    continue when not found;
    for v_user in
      select pa.user_id
        from public.campaign_participants cp
        join public.participants pa on pa.id = cp.participant_id
        join public.profiles pr on pr.id = pa.user_id and pr.account_status = 'active'
       where cp.campaign_id = w.campaign_id and cp.status = 'active'
         and not exists (
           select 1 from public.submissions s
            where s.campaign_participant_id = cp.id and s.campaign_week_id = w.id and s.deleted_at is null
              and s.status in ('pending_review', 'approved', 'flagged'))
    loop
      perform public.emit_notification(v_user, 'submission_deadline_soon',
        'Last day to enter week ' || w.week_number || ': ' || w.theme_title,
        'Submissions for ' || w.title || ' close within 24 hours.',
        '/portal/submit', jsonb_build_object('campaign_id', w.campaign_id, 'week_id', w.id));
      v_sent := v_sent + 1;
    end loop;
  end loop;

  -- Voting closes within 24 h → participants with an approved entry that week.
  for w in
    select wk.id, wk.week_number, c.id as campaign_id, c.title, c.slug
      from public.campaign_weeks wk
      join public.campaigns c on c.id = wk.campaign_id
     where c.deleted_at is null and c.status = 'active' and wk.status = 'voting'
       and wk.voting_closes_at > now() and wk.voting_closes_at <= now() + interval '24 hours'
  loop
    insert into public.scheduler_events (dedupe_key) values ('voting_closing:' || w.id) on conflict do nothing;
    continue when not found;
    for v_user in
      select pa.user_id
        from public.submissions s
        join public.campaign_participants cp on cp.id = s.campaign_participant_id and cp.status = 'active'
        join public.participants pa on pa.id = cp.participant_id
        join public.profiles pr on pr.id = pa.user_id and pr.account_status = 'active'
       where s.campaign_week_id = w.id and s.status = 'approved' and s.deleted_at is null
    loop
      perform public.emit_notification(v_user, 'voting_closing_soon',
        'Voting for week ' || w.week_number || ' closes soon',
        'Less than 24 hours left. Share your entry for a final push!',
        '/campaigns/' || w.slug || '/leaderboard', jsonb_build_object('campaign_id', w.campaign_id, 'week_id', w.id));
      v_sent := v_sent + 1;
    end loop;
  end loop;

  -- Housekeeping: read notifications older than 180 days.
  delete from public.notifications where read_at is not null and created_at < now() - interval '180 days';
  return v_sent;
end;
$$;
revoke execute on function public.send_scheduled_reminders() from public, anon, authenticated;

-- Saves the caller's in-app preferences in one call: p_disabled = types to mute.
create or replace function public.set_notification_preferences(p_disabled text[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_types text[] := array['campaign_published', 'registration_opened', 'week_published', 'submission_received',
                          'submission_approved', 'submission_rejected', 'submission_deadline_soon', 'voting_opened',
                          'voting_closing_soon', 'campaign_completed', 'final_leaderboard', 'export_ready'];
  t text;
begin
  if auth.uid() is null then
    raise exception 'Please sign in first' using errcode = '42501';
  end if;
  foreach t in array v_types loop
    insert into public.notification_preferences (user_id, type, channel, enabled)
    values (auth.uid(), t, 'in_app', not (t = any (coalesce(p_disabled, '{}'))))
    on conflict (user_id, type, channel) do update set enabled = excluded.enabled;
  end loop;
end;
$$;
revoke execute on function public.set_notification_preferences(text[]) from public, anon;
grant execute on function public.set_notification_preferences(text[]) to authenticated;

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

  perform public.send_scheduled_reminders();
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
