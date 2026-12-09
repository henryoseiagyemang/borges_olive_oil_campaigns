"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getServerSupabase } from "@/lib/supabase/server";
import { fail, fromDb, fromZod, ok, type Result } from "@/lib/errors";
import { becomeParticipantSchema, joinCampaignSchema, reasonSchema } from "./schemas";

const id = z.uuid();

function refresh() {
  revalidatePath("/portal", "layout");
  revalidatePath("/admin/participants", "layout");
  revalidatePath("/admin/campaigns", "layout");
}

export async function becomeParticipant(input: unknown): Promise<Result<{ participantNumber: string }>> {
  const parsed = becomeParticipantSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await getServerSupabase();
  const { data, error } = await supabase.rpc("become_participant", {
    p_full_name: parsed.data.fullName,
    p_phone: parsed.data.phone,
    p_bio: parsed.data.bio,
  });
  if (error) return fromDb(error);
  refresh();
  return ok({ participantNumber: data });
}

export async function joinCampaign(input: unknown): Promise<Result> {
  const parsed = joinCampaignSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await getServerSupabase();
  const { error } = await supabase.rpc("join_campaign", {
    p_campaign: parsed.data.campaignId,
    p_accept_terms: parsed.data.acceptTerms,
  });
  if (error) return fromDb(error);
  refresh();
  return ok(undefined);
}

export async function withdrawFromCampaign(campaignId: string): Promise<Result> {
  if (!id.safeParse(campaignId).success) return fail("invalid", "Invalid campaign.");
  const supabase = await getServerSupabase();
  const { error } = await supabase.rpc("withdraw_from_campaign", { p_campaign: campaignId });
  if (error) return fromDb(error);
  refresh();
  return ok(undefined);
}

export async function updateAvatar(path: string | null): Promise<Result> {
  const supabase = await getServerSupabase();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return fail("unauthenticated", "Please sign in again.");
  if (path !== null && !new RegExp(`^${userId}/[0-9a-f-]{36}\\.(jpg|jpeg|png|webp)$`).test(path)) {
    return fail("invalid", "That image path isn't valid.");
  }
  const { error } = await supabase.from("profiles").update({ avatar_path: path }).eq("id", userId);
  if (error) return fromDb(error);
  refresh();
  return ok(undefined);
}

export async function disqualifyParticipant(campaignParticipantId: string, reason: unknown): Promise<Result> {
  const parsedReason = reasonSchema.safeParse(reason);
  if (!id.safeParse(campaignParticipantId).success) return fail("invalid", "Invalid participant.");
  if (!parsedReason.success) return fromZod(parsedReason.error);
  const supabase = await getServerSupabase();
  const { error } = await supabase.rpc("disqualify_participant", {
    p_campaign_participant: campaignParticipantId,
    p_reason: parsedReason.data,
  });
  if (error) return fromDb(error);
  refresh();
  return ok(undefined);
}

export async function reinstateParticipant(campaignParticipantId: string): Promise<Result> {
  if (!id.safeParse(campaignParticipantId).success) return fail("invalid", "Invalid participant.");
  const supabase = await getServerSupabase();
  const { error } = await supabase.rpc("reinstate_participant", { p_campaign_participant: campaignParticipantId });
  if (error) return fromDb(error);
  refresh();
  return ok(undefined);
}
