import "server-only";
import { getServerSupabase } from "@/lib/supabase/server";

export type DashboardStats = {
  campaigns: number;
  active_campaigns: number;
  participants: number;
  submissions: number;
  approved: number;
  pending: number;
  votes: number;
  voters: number;
  media_files: number;
  media_bytes: number;
};

export type Engagement = {
  participants: number;
  with_entry: number;
  avg_entries: number;
  finished_weeks: number;
  submission_rate: number | null;
  approval_rate: number | null;
};

/** Everything the admin overview needs, scoped to one campaign or all the caller manages. */
export async function getDashboard(campaignId: string | null, days = 30) {
  const supabase = await getServerSupabase();
  const [stats, series, weeks, engagement] = await Promise.all([
    supabase.rpc("dashboard_stats", { p_campaign: campaignId ?? undefined }),
    supabase.rpc("activity_series", { p_campaign: campaignId ?? undefined, p_days: days }),
    campaignId ? supabase.rpc("weekly_breakdown", { p_campaign: campaignId }) : Promise.resolve({ data: [], error: null }),
    campaignId ? supabase.rpc("engagement_stats", { p_campaign: campaignId }) : Promise.resolve({ data: null, error: null }),
  ]);
  if (stats.error) throw stats.error;
  if (series.error) throw series.error;
  return {
    stats: stats.data as unknown as DashboardStats,
    series: (series.data ?? []).map((d) => ({
      day: d.day,
      joins: Number(d.joins),
      submissions: Number(d.submissions),
      votes: Number(d.votes),
    })),
    weeks: (weeks.data ?? []).map((w) => ({
      week: `Week ${w.week_number}`,
      theme: w.theme_title,
      entries: Number(w.entries),
      approved: Number(w.approved),
      votes: Number(w.votes),
    })),
    engagement: engagement.data as unknown as Engagement | null,
  };
}
