import "server-only";
import { getServerSupabase } from "@/lib/supabase/server";

export const VOTES_PAGE_SIZE = 50;
export type VoteFilter = "all" | "flagged" | "invalidated";

export type VoteStats = {
  valid: number;
  invalidated: number;
  flagged: number;
  rejected_24h: number;
  unique_devices: number;
  rejections_by_reason: Record<string, number>;
};

export async function getVoteStats(campaignId: string): Promise<VoteStats | null> {
  const supabase = await getServerSupabase();
  const { data, error } = await supabase.rpc("campaign_vote_stats", { p_campaign: campaignId });
  if (error) throw error;
  return (data as unknown as VoteStats) ?? null;
}

/** Votes for staff review (RLS: campaign staff only). */
export async function listVotes({ campaignId, filter, page }: { campaignId: string; filter: VoteFilter; page: number }) {
  const supabase = await getServerSupabase();
  let query = supabase
    .from("votes")
    .select(
      `id, status, created_at, voter_key, voter_user_id, ip_hash, ip_net_hash, suspicious_flags, invalidated_reason, invalidated_at,
       submissions(id, title), campaign_weeks(week_number),
       campaign_participants(participants(id, participant_number, profiles(full_name)))`,
      { count: "exact" },
    )
    .eq("campaign_id", campaignId)
    .order("created_at", { ascending: false })
    .range((page - 1) * VOTES_PAGE_SIZE, page * VOTES_PAGE_SIZE - 1);
  if (filter === "flagged") query = query.eq("status", "valid").not("suspicious_flags", "eq", "{}");
  if (filter === "invalidated") query = query.eq("status", "invalidated");
  const { data, count, error } = await query;
  if (error) throw error;
  return {
    total: count ?? 0,
    rows: data.map((v) => ({
      id: v.id,
      status: v.status,
      createdAt: v.created_at,
      voter: v.voter_user_id ? ("account" as const) : ("device" as const),
      voterShort: v.voter_key.slice(2, 10),
      ipShort: v.ip_hash?.slice(0, 8) ?? null,
      netShort: v.ip_net_hash?.slice(0, 8) ?? null,
      flags: v.suspicious_flags,
      invalidatedReason: v.invalidated_reason,
      entryTitle: v.submissions?.title ?? "Entry",
      submissionId: v.submissions?.id ?? null,
      weekNumber: v.campaign_weeks?.week_number ?? null,
      participantId: v.campaign_participants?.participants?.id ?? null,
      participantNumber: v.campaign_participants?.participants?.participant_number ?? "",
      participantName: v.campaign_participants?.participants?.profiles?.full_name ?? "",
    })),
  };
}

export type VoteRow = Awaited<ReturnType<typeof listVotes>>["rows"][number];
