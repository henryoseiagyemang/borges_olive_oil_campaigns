"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { getServerSupabase } from "@/lib/supabase/server";
import type { Json } from "@/types/database";
import { fail, fromDb, fromZod, ok, type Result } from "@/lib/errors";
import { CAMPAIGNS_TAG } from "./server/public";
import {
  campaignDetailsSchema,
  createCampaignSchema,
  settingsSchema,
  staffSchema,
  statusActionSchema,
  weekActionSchema,
  weekSchema,
} from "./schemas";

const id = z.uuid();

/** Refresh public caches and the admin pages for a campaign after any mutation. */
function refresh(campaignId?: string) {
  updateTag(CAMPAIGNS_TAG);
  revalidatePath("/admin/campaigns", "layout");
  if (campaignId) revalidatePath(`/admin/campaigns/${campaignId}`, "layout");
}

export async function createCampaign(input: unknown): Promise<Result<{ id: string; warning?: string }>> {
  const parsed = createCampaignSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const v = parsed.data;
  const supabase = await getServerSupabase();

  const { data: campaignId, error } = await supabase.rpc("create_campaign_with_weeks", {
    p: {
      title: v.title,
      slug: v.slug,
      description: v.description,
      topic: v.topic,
      objective: v.objective,
      start_date: v.startDate,
      duration_weeks: v.durationWeeks,
      registration_opens_at: v.registrationOpensAt,
      registration_closes_at: v.registrationClosesAt,
      terms: v.terms,
      timezone: v.timezone,
    },
  });
  if (error) return fromDb(error);

  let warning: string | undefined;
  if (v.adminEmail) {
    const { error: staffError } = await supabase.rpc("assign_campaign_staff", {
      p_campaign: campaignId,
      p_email: v.adminEmail,
      p_role: "campaign_admin",
    });
    if (staffError) warning = `Campaign created, but the administrator wasn't assigned: ${staffError.message}`;
  }
  refresh(campaignId);
  return ok({ id: campaignId, warning });
}

export async function updateCampaignDetails(campaignId: string, input: unknown): Promise<Result> {
  if (!id.safeParse(campaignId).success) return fail("invalid", "Invalid campaign.");
  const parsed = campaignDetailsSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const v = parsed.data;
  const supabase = await getServerSupabase();
  const { error } = await supabase.rpc("update_campaign", {
    p_campaign: campaignId,
    p: {
      title: v.title,
      slug: v.slug,
      description: v.description,
      topic: v.topic,
      objective: v.objective,
      terms: v.terms,
      timezone: v.timezone,
      registration_opens_at: v.registrationOpensAt,
      registration_closes_at: v.registrationClosesAt,
    },
  });
  if (error) return fromDb(error);
  refresh(campaignId);
  return ok(undefined);
}

const assetSchema = z.object({
  field: z.enum(["banner_path", "thumbnail_path"]),
  path: z.string().max(200).nullable(),
});

export async function setCampaignAsset(campaignId: string, input: unknown): Promise<Result> {
  if (!id.safeParse(campaignId).success) return fail("invalid", "Invalid campaign.");
  const parsed = assetSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const { field, path } = parsed.data;
  // Only accept objects inside this campaign's folder with a generated name.
  if (path && !new RegExp(`^${campaignId}/[0-9a-f-]{36}\\.(jpg|jpeg|png|webp)$`).test(path)) {
    return fail("invalid", "That image path isn't valid for this campaign.");
  }
  const supabase = await getServerSupabase();
  const { error } = await supabase.rpc("update_campaign", { p_campaign: campaignId, p: { [field]: path ?? "" } });
  if (error) return fromDb(error);
  refresh(campaignId);
  return ok(undefined);
}

export async function setCampaignStatus(campaignId: string, input: unknown): Promise<Result<string>> {
  if (!id.safeParse(campaignId).success) return fail("invalid", "Invalid campaign.");
  const parsed = statusActionSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await getServerSupabase();
  const { data, error } = await supabase.rpc("set_campaign_status", {
    p_campaign: campaignId,
    p_action: parsed.data.action,
    p_reason: parsed.data.reason,
  });
  if (error) return fromDb(error);
  refresh(campaignId);
  return ok(data);
}

export async function deleteCampaign(campaignId: string): Promise<Result> {
  if (!id.safeParse(campaignId).success) return fail("invalid", "Invalid campaign.");
  const supabase = await getServerSupabase();
  const { error } = await supabase.rpc("delete_campaign", { p_campaign: campaignId });
  if (error) return fromDb(error);
  refresh();
  return ok(undefined);
}

export async function rescheduleCampaign(campaignId: string, startIso: unknown): Promise<Result> {
  if (!id.safeParse(campaignId).success) return fail("invalid", "Invalid campaign.");
  const parsed = z.iso.datetime({ offset: true }).safeParse(startIso);
  if (!parsed.success) return fail("invalid", "Enter a valid start date.");
  const supabase = await getServerSupabase();
  const { error } = await supabase.rpc("reschedule_campaign", { p_campaign: campaignId, p_start: parsed.data });
  if (error) return fromDb(error);
  refresh(campaignId);
  return ok(undefined);
}

export async function updateSettings(campaignId: string, input: unknown): Promise<Result> {
  if (!id.safeParse(campaignId).success) return fail("invalid", "Invalid campaign.");
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const v = parsed.data;
  const supabase = await getServerSupabase();
  const { data: perms } = await supabase.rpc("can_edit_voting", { p_campaign: campaignId });
  const { data: isAdmin } = await supabase.rpc("is_campaign_admin", { p_campaign: campaignId });

  // Send only the groups this user may change, so a moderator with voting rights
  // can save voting settings without tripping the admin-only media defaults.
  const payload: { [key: string]: Json } = {};
  if (perms) {
    Object.assign(payload, {
      voting_rules: {
        strategy: v.strategy,
        rate_limit_per_minute: v.rateLimitPerMinute,
        ...(v.strategy === "multiple" ? { daily_cap: v.dailyCap } : {}),
      },
      public_vote_totals: v.publicVoteTotals,
      participants_can_vote: v.participantsCanVote,
      ip_votes_per_participant_week: v.ipVotesPerParticipantWeek,
      ip_votes_per_hour: v.ipVotesPerHour,
    });
  }
  if (isAdmin) {
    Object.assign(payload, {
      default_allowed_media: v.defaultAllowedMedia,
      default_max_images: v.defaultMaxImages,
      default_max_videos: v.defaultMaxVideos,
      default_max_file_size_mb: v.defaultMaxFileSizeMb,
    });
  }
  if (Object.keys(payload).length === 0) return fail("forbidden", "You don't have permission to change these settings.");

  const { error } = await supabase.rpc("update_campaign_settings", { p_campaign: campaignId, p: payload });
  if (error) return fromDb(error);
  refresh(campaignId);
  return ok(undefined);
}

// ── Weeks ─────────────────────────────────────────────────────────────────

export async function updateWeek(campaignId: string, weekId: string, input: unknown): Promise<Result> {
  if (!id.safeParse(weekId).success) return fail("invalid", "Invalid week.");
  const parsed = weekSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const v = parsed.data;
  const supabase = await getServerSupabase();
  const { error } = await supabase.rpc("update_campaign_week", {
    p_week: weekId,
    p: {
      theme_title: v.themeTitle,
      theme_description: v.themeDescription,
      theme_instructions: v.themeInstructions,
      week_start: v.weekStart,
      week_end: v.weekEnd,
      submission_opens_at: v.submissionOpensAt,
      submission_deadline: v.submissionDeadline,
      voting_opens_at: v.votingOpensAt,
      voting_closes_at: v.votingClosesAt,
      allowed_media: v.allowedMedia,
      max_images: v.maxImages,
      max_videos: v.maxVideos,
      max_file_size_mb: v.maxFileSizeMb,
      max_video_seconds: v.maxVideoSeconds,
    },
  });
  if (error) return fromDb(error);
  refresh(campaignId);
  return ok(undefined);
}

export async function setWeekImage(campaignId: string, weekId: string, path: string | null): Promise<Result> {
  if (!id.safeParse(weekId).success) return fail("invalid", "Invalid week.");
  if (path && !new RegExp(`^${campaignId}/weeks/[0-9a-f-]{36}\\.(jpg|jpeg|png|webp)$`).test(path)) {
    return fail("invalid", "That image path isn't valid for this campaign.");
  }
  const supabase = await getServerSupabase();
  const { error } = await supabase.rpc("update_campaign_week", { p_week: weekId, p: { theme_image_path: path ?? "" } });
  if (error) return fromDb(error);
  refresh(campaignId);
  return ok(undefined);
}

export async function addWeek(campaignId: string): Promise<Result> {
  if (!id.safeParse(campaignId).success) return fail("invalid", "Invalid campaign.");
  const supabase = await getServerSupabase();
  const { error } = await supabase.rpc("add_campaign_week", { p_campaign: campaignId });
  if (error) return fromDb(error);
  refresh(campaignId);
  return ok(undefined);
}

export async function deleteWeek(campaignId: string, weekId: string): Promise<Result> {
  if (!id.safeParse(weekId).success) return fail("invalid", "Invalid week.");
  const supabase = await getServerSupabase();
  const { error } = await supabase.rpc("delete_campaign_week", { p_week: weekId });
  if (error) return fromDb(error);
  refresh(campaignId);
  return ok(undefined);
}

export async function reorderWeeks(campaignId: string, ids: unknown): Promise<Result> {
  const parsed = z.array(z.uuid()).min(2).max(52).safeParse(ids);
  if (!id.safeParse(campaignId).success || !parsed.success) return fail("invalid", "Invalid order.");
  const supabase = await getServerSupabase();
  const { error } = await supabase.rpc("reorder_campaign_weeks", { p_campaign: campaignId, p_ids: parsed.data });
  if (error) return fromDb(error);
  refresh(campaignId);
  return ok(undefined);
}

export async function setWeekStatus(campaignId: string, weekId: string, action: unknown): Promise<Result<string>> {
  const parsed = weekActionSchema.safeParse(action);
  if (!id.safeParse(weekId).success || !parsed.success) return fail("invalid", "Invalid action.");
  const supabase = await getServerSupabase();
  const { data, error } = await supabase.rpc("set_week_status", { p_week: weekId, p_action: parsed.data });
  if (error) return fromDb(error);
  refresh(campaignId);
  return ok(data);
}

// ── Staff ─────────────────────────────────────────────────────────────────

export async function assignStaff(campaignId: string, input: unknown): Promise<Result> {
  if (!id.safeParse(campaignId).success) return fail("invalid", "Invalid campaign.");
  const parsed = staffSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await getServerSupabase();
  const { error } = await supabase.rpc("assign_campaign_staff", {
    p_campaign: campaignId,
    p_email: parsed.data.email,
    p_role: parsed.data.role,
    p_permissions: parsed.data.role === "moderator" ? { can_edit_voting: parsed.data.canEditVoting } : {},
  });
  if (error) return fromDb(error);
  refresh(campaignId);
  return ok(undefined);
}

const staffUpdateSchema = z.object({
  role: z.enum(["campaign_admin", "moderator"]),
  canEditVoting: z.boolean(),
});

/** Changes an existing staff member's role or moderator permission (super admin). */
export async function updateStaff(campaignId: string, userId: string, input: unknown): Promise<Result> {
  if (!id.safeParse(campaignId).success || !id.safeParse(userId).success) return fail("invalid", "Invalid request.");
  const parsed = staffUpdateSchema.safeParse(input);
  if (!parsed.success) return fail("invalid", "Invalid request.");
  const supabase = await getServerSupabase();
  const { error } = await supabase.rpc("update_campaign_staff", {
    p_campaign: campaignId,
    p_user: userId,
    p_role: parsed.data.role,
    p_can_edit_voting: parsed.data.canEditVoting,
  });
  if (error) return fromDb(error);
  refresh(campaignId);
  revalidatePath(`/admin/users/${userId}`);
  return ok(undefined);
}

export async function removeStaff(campaignId: string, userId: string): Promise<Result> {
  if (!id.safeParse(campaignId).success || !id.safeParse(userId).success) return fail("invalid", "Invalid request.");
  const supabase = await getServerSupabase();
  const { error } = await supabase.rpc("remove_campaign_staff", { p_campaign: campaignId, p_user: userId });
  if (error) return fromDb(error);
  refresh(campaignId);
  return ok(undefined);
}
