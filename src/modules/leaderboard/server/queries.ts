import "server-only";
import { getServerSupabase } from "@/lib/supabase/server";

/**
 * Leaderboards are read live (not cached) so they reflect every vote and
 * invalidation. The session client is used: staff of the campaign get vote
 * counts even when the campaign hides totals; everyone else gets positions,
 * plus counts only when totals are public.
 */
export type WeekRow = {
  rank_position: number;
  previous_rank: number | null;
  participant_number: string;
  full_name: string;
  avatar_path: string | null;
  submission_id: string;
  submission_title: string;
  cover_media_id: string | null;
  votes: number | null;
};

export type OverallRow = {
  rank_position: number;
  previous_rank: number | null;
  participant_number: string;
  full_name: string;
  avatar_path: string | null;
  votes: number | null;
  weekly: { week_number: number; votes?: number }[];
  weeks_entered: number;
};

export async function getWeekLeaderboard(weekId: string): Promise<WeekRow[]> {
  const supabase = await getServerSupabase();
  const { data, error } = await supabase.rpc("week_leaderboard", { p_week: weekId });
  if (error) throw error;
  return data as unknown as WeekRow[];
}

export async function getOverallLeaderboard(campaignId: string): Promise<OverallRow[]> {
  const supabase = await getServerSupabase();
  const { data, error } = await supabase.rpc("overall_leaderboard", { p_campaign: campaignId });
  if (error) throw error;
  return data as unknown as OverallRow[];
}
