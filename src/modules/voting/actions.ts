"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { getServerSupabase } from "@/lib/supabase/server";
import { fail, fromDb, fromZod, ok, type Result } from "@/lib/errors";
import { CAMPAIGNS_TAG } from "@/modules/campaigns/server/public";

const invalidateSchema = z.object({
  voteIds: z.array(z.uuid()).min(1).max(1000),
  reason: z.string().trim().min(3, "Give a short reason").max(500),
});

export async function invalidateVotes(input: unknown): Promise<Result<number>> {
  const parsed = invalidateSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await getServerSupabase();
  const { data, error } = await supabase.rpc("invalidate_votes", {
    p_votes: parsed.data.voteIds,
    p_reason: parsed.data.reason,
  });
  if (error) return fromDb(error);
  updateTag(CAMPAIGNS_TAG);
  revalidatePath("/admin/votes");
  return ok(data ?? 0);
}

export async function restoreVote(voteId: string): Promise<Result> {
  if (!z.uuid().safeParse(voteId).success) return fail("invalid", "Invalid vote.");
  const supabase = await getServerSupabase();
  const { error } = await supabase.rpc("restore_vote", { p_vote: voteId });
  if (error) return fromDb(error);
  updateTag(CAMPAIGNS_TAG);
  revalidatePath("/admin/votes");
  return ok(undefined);
}
