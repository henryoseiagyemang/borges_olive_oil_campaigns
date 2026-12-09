import "server-only";
import { getServerSupabase } from "@/lib/supabase/server";
import type { Sheet } from "@/lib/xlsx";
import { REPORTS, type ReportKey } from "../reports";

type Row = Record<string, string | number | boolean | null>;
const iso = (v: string | null) => (v ? new Date(v).toISOString().replace("T", " ").slice(0, 16) + " UTC" : null);

/**
 * Builds report sheets with the caller's session (the SQL functions return
 * rows only to campaign admins). The first sheet is what the CSV contains.
 */
export async function buildReport(key: ReportKey, campaignId: string): Promise<Sheet[]> {
  const supabase = await getServerSupabase();
  const sheet = (name: string, columns: string[], rows: Row[]): Sheet => ({
    name,
    columns,
    rows: rows.map((r) => columns.map((c) => r[c] ?? null)),
  });

  switch (key) {
    case "participants": {
      const { data, error } = await supabase.rpc("report_participants", { p_campaign: campaignId });
      if (error) throw error;
      return [
        sheet(
          REPORTS.participants.label,
          ["participant_number", "full_name", "email", "phone", "status", "joined_at", "accepted_terms_at", "entries", "approved_entries", "valid_votes", "disqualified_reason"],
          data.map((r) => ({
            ...r,
            joined_at: iso(r.joined_at),
            accepted_terms_at: iso(r.accepted_terms_at),
            entries: Number(r.entries),
            approved_entries: Number(r.approved_entries),
            valid_votes: Number(r.valid_votes),
          })),
        ),
      ];
    }
    case "submissions": {
      const { data, error } = await supabase.rpc("report_submissions", { p_campaign: campaignId });
      if (error) throw error;
      return [
        sheet(
          REPORTS.submissions.label,
          ["week_number", "theme_title", "participant_number", "full_name", "title", "caption", "status", "rejection_reason", "submitted_at", "approved_at", "photos", "videos", "valid_votes", "submission_id"],
          data.map((r) => ({
            ...r,
            submitted_at: iso(r.submitted_at),
            approved_at: iso(r.approved_at),
            photos: Number(r.photos),
            videos: Number(r.videos),
          })),
        ),
      ];
    }
    case "weekly-votes": {
      const { data, error } = await supabase.rpc("report_weekly_votes", { p_campaign: campaignId });
      if (error) throw error;
      return [
        sheet(
          REPORTS["weekly-votes"].label,
          ["week_number", "theme_title", "rank_position", "participant_number", "full_name", "entry_title", "valid_votes"],
          data as unknown as Row[],
        ),
      ];
    }
    case "leaderboard": {
      const { data, error } = await supabase.rpc("report_overall", { p_campaign: campaignId });
      if (error) throw error;
      const weeks = [...new Set(data.flatMap((r) => (r.weekly as { week_number: number }[]).map((w) => w.week_number)))].sort((a, b) => a - b);
      const weekCols = weeks.map((w) => `week_${w}_votes`);
      return [
        sheet(
          REPORTS.leaderboard.label,
          ["rank_position", "participant_number", "full_name", "email", "valid_votes", "weeks_entered", ...weekCols],
          data.map((r) => {
            const byWeek = new Map((r.weekly as { week_number: number; votes: number }[]).map((w) => [w.week_number, w.votes]));
            return {
              rank_position: r.rank_position,
              participant_number: r.participant_number,
              full_name: r.full_name,
              email: r.email,
              valid_votes: r.valid_votes,
              weeks_entered: r.weeks_entered,
              ...Object.fromEntries(weeks.map((w) => [`week_${w}_votes`, byWeek.get(w) ?? null])),
            };
          }),
        ),
      ];
    }
    case "summary": {
      const [{ data: campaign }, stats, engagement, weeks] = await Promise.all([
        supabase.from("campaigns").select("title, slug, status, start_date, end_date, duration_weeks").eq("id", campaignId).maybeSingle(),
        supabase.rpc("dashboard_stats", { p_campaign: campaignId }),
        supabase.rpc("engagement_stats", { p_campaign: campaignId }),
        supabase.rpc("weekly_breakdown", { p_campaign: campaignId }),
      ]);
      const s = (stats.data ?? {}) as Record<string, number>;
      const e = (engagement.data ?? {}) as Record<string, number | null>;
      const facts: Row[] = [
        { metric: "Campaign", value: campaign?.title ?? "" },
        { metric: "Status", value: campaign?.status ?? "" },
        { metric: "Runs", value: campaign ? `${iso(campaign.start_date)} → ${iso(campaign.end_date)}` : "" },
        { metric: "Weeks", value: campaign?.duration_weeks ?? null },
        { metric: "Active participants", value: s.participants ?? 0 },
        { metric: "Entries submitted", value: s.submissions ?? 0 },
        { metric: "Entries approved", value: s.approved ?? 0 },
        { metric: "Entries awaiting review", value: s.pending ?? 0 },
        { metric: "Valid votes", value: s.votes ?? 0 },
        { metric: "Unique voters (devices/accounts)", value: s.voters ?? 0 },
        { metric: "Participants with an entry", value: e.with_entry ?? 0 },
        { metric: "Average entries per participant", value: e.avg_entries ?? 0 },
        { metric: "Submission rate (finished weeks, %)", value: e.submission_rate ?? null },
        { metric: "Approval rate (%)", value: e.approval_rate ?? null },
        { metric: "Media files", value: s.media_files ?? 0 },
      ];
      return [
        sheet("Summary", ["metric", "value"], facts),
        sheet(
          "By week",
          ["week_number", "theme_title", "status", "entries", "approved", "votes"],
          (weeks.data ?? []).map((w) => ({ ...w, entries: Number(w.entries), approved: Number(w.approved), votes: Number(w.votes) })),
        ),
      ];
    }
  }
}
