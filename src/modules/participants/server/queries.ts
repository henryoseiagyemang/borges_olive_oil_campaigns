import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { getServerSupabase } from "@/lib/supabase/server";
import { PARTICIPANTS_PAGE_SIZE, type ParticipantFilters } from "../schemas";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The signed-in user's participant record, or null if they haven't become a participant. */
export const getMyParticipant = cache(async () => {
  const supabase = await getServerSupabase();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;
  const { data, error } = await supabase
    .from("participants")
    .select("id, participant_number, registered_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return data;
});

/** The signed-in participant's campaigns, with each campaign's weeks (for "this week"). */
export async function getMyParticipations(participantId: string) {
  const supabase = await getServerSupabase();
  const { data, error } = await supabase
    .from("campaign_participants")
    .select(
      `id, status, joined_at, disqualified_reason,
       campaigns(id, title, slug, topic, status, timezone, thumbnail_path, banner_path, duration_weeks, start_date, end_date,
         campaign_weeks(id, week_number, theme_title, theme_description, theme_instructions, theme_image_path, status,
           week_start, week_end, submission_opens_at, submission_deadline, voting_opens_at, voting_closes_at,
           allowed_media, max_images, max_videos))`,
    )
    .eq("participant_id", participantId)
    .order("joined_at", { ascending: false });
  if (error) throw error;
  return data.flatMap((row) =>
    row.campaigns
      ? [{ ...row, campaign: { ...row.campaigns, campaign_weeks: [...row.campaigns.campaign_weeks].sort((a, b) => a.week_number - b.week_number) } }]
      : [],
  );
}

export async function listParticipants(filters: ParticipantFilters) {
  const supabase = await getServerSupabase();
  const { data, error } = await supabase.rpc("admin_list_participants", {
    p_campaign: filters.campaign,
    p_query: filters.q,
    p_status: filters.status,
    p_limit: PARTICIPANTS_PAGE_SIZE,
    p_offset: (filters.page - 1) * PARTICIPANTS_PAGE_SIZE,
  });
  if (error) throw error;
  return { rows: data, total: data[0]?.total_count ?? 0 };
}

export async function getParticipantDetail(participantId: string) {
  if (!UUID.test(participantId)) notFound();
  const supabase = await getServerSupabase();
  const { data: participant, error } = await supabase
    .from("participants")
    .select("id, user_id, participant_number, registered_at")
    .eq("id", participantId)
    .maybeSingle();
  if (error) throw error;
  if (!participant) notFound();

  const [profile, participations, history] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, email, phone, bio, avatar_path, account_status, suspended_reason, suspended_at, created_at")
      .eq("id", participant.user_id)
      .single(),
    supabase
      .from("campaign_participants")
      .select("id, campaign_id, status, joined_at, accepted_terms_at, disqualified_reason, disqualified_at, withdrawn_at, campaigns(title, slug, status)")
      .eq("participant_id", participantId)
      .order("joined_at", { ascending: false }),
    supabase
      .from("audit_logs")
      .select("id, action, created_at, diff, campaign_id")
      .or(`entity_id.eq.${participantId},entity_id.eq.${participant.user_id}`)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);
  if (profile.error) throw profile.error;
  if (participations.error) throw participations.error;

  // Participation-level audit entries are keyed by campaign_participant id.
  const cpIds = participations.data.map((p) => p.id);
  const cpHistory = cpIds.length
    ? await supabase
        .from("audit_logs")
        .select("id, action, created_at, diff, campaign_id")
        .in("entity_id", cpIds)
        .order("created_at", { ascending: false })
        .limit(50)
    : { data: [] as NonNullable<typeof history.data> };

  const events = [...(history.data ?? []), ...(cpHistory.data ?? [])].sort((a, b) =>
    b.created_at.localeCompare(a.created_at),
  );

  // Weeks that can still take entries, for granting deadline extensions.
  const campaignIds = [...new Set(participations.data.map((p) => p.campaign_id))];
  const { data: weeks } = campaignIds.length
    ? await supabase
        .from("campaign_weeks")
        .select("id, campaign_id, week_number, theme_title, status")
        .in("campaign_id", campaignIds)
        .in("status", ["open", "submissions_closed", "voting"])
        .order("week_number")
    : { data: [] };

  return { participant, profile: profile.data, participations: participations.data, events, weeks: weeks ?? [] };
}

/** Campaigns the staff member can filter by. */
export async function listFilterCampaigns() {
  const supabase = await getServerSupabase();
  const { data, error } = await supabase
    .from("campaigns")
    .select("id, title")
    .is("deleted_at", null)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}
