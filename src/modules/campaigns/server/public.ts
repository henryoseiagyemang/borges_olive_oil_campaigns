import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getPublicSupabase } from "@/lib/supabase/public";

/**
 * Public, cached reads (anon role, no cookies). Tagged "campaigns" so admin
 * mutations refresh them immediately via updateTag; time-driven status changes
 * by the scheduler show up within the cacheLife window.
 */
export const CAMPAIGNS_TAG = "campaigns";

const CAMPAIGN_FIELDS =
  "id, title, slug, description, topic, objective, banner_path, thumbnail_path, start_date, end_date, duration_weeks, status, registration_opens_at, registration_closes_at, terms, timezone";
const WEEK_FIELDS =
  "id, week_number, theme_title, theme_description, theme_instructions, theme_image_path, week_start, week_end, submission_opens_at, submission_deadline, voting_opens_at, voting_closes_at, allowed_media, max_images, max_videos, status";

export async function getPublicCampaigns() {
  "use cache";
  cacheTag(CAMPAIGNS_TAG);
  cacheLife("minutes");
  const { data, error } = await getPublicSupabase()
    .from("campaigns")
    .select(`${CAMPAIGN_FIELDS}, campaign_weeks(${WEEK_FIELDS})`)
    .order("start_date", { ascending: false });
  if (error) throw error;
  return data.map((c) => ({
    ...c,
    campaign_weeks: [...c.campaign_weeks].sort((a, b) => a.week_number - b.week_number),
  }));
}

export async function getPublicCampaign(slug: string) {
  "use cache";
  cacheTag(CAMPAIGNS_TAG, `campaign:${slug}`);
  cacheLife("minutes");
  const { data, error } = await getPublicSupabase()
    .from("campaigns")
    .select(`${CAMPAIGN_FIELDS}, campaign_weeks(${WEEK_FIELDS}), campaign_settings(public_vote_totals)`)
    .eq("slug", slug.toLowerCase())
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return { ...data, campaign_weeks: [...data.campaign_weeks].sort((a, b) => a.week_number - b.week_number) };
}

export type PublicCampaign = Awaited<ReturnType<typeof getPublicCampaigns>>[number];
export type PublicWeek = PublicCampaign["campaign_weeks"][number];
