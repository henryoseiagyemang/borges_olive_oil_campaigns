"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { getServerSupabase } from "@/lib/supabase/server";
import { fail, fromDb, fromZod, ok, type Result } from "@/lib/errors";
import { CAMPAIGNS_TAG } from "@/modules/campaigns/server/public";
import { registerMedia, removeObjects, verifyUploadedObject } from "./server/media";

const id = z.uuid();

const entrySchema = z.object({
  title: z.string().trim().min(2, "Give your entry a title").max(120),
  caption: z.string().trim().max(1000, "Keep the caption under 1000 characters"),
});
export type EntryInput = z.infer<typeof entrySchema>;

function refresh(submissionId?: string) {
  revalidatePath("/portal", "layout");
  revalidatePath("/admin/moderation");
  if (submissionId) revalidatePath(`/portal/submissions/${submissionId}`);
}

export async function startEntry(weekId: string, input: unknown): Promise<Result<{ id: string }>> {
  if (!id.safeParse(weekId).success) return fail("invalid", "Invalid week.");
  const parsed = entrySchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await getServerSupabase();
  const { data, error } = await supabase.rpc("create_submission", {
    p_week: weekId,
    p_title: parsed.data.title,
    p_caption: parsed.data.caption,
  });
  if (error) return fromDb(error);
  refresh(data);
  return ok({ id: data });
}

export async function updateEntry(submissionId: string, input: unknown): Promise<Result> {
  if (!id.safeParse(submissionId).success) return fail("invalid", "Invalid entry.");
  const parsed = entrySchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await getServerSupabase();
  const { error } = await supabase.rpc("update_submission", {
    p_submission: submissionId,
    p_title: parsed.data.title,
    p_caption: parsed.data.caption,
  });
  if (error) return fromDb(error);
  refresh(submissionId);
  return ok(undefined);
}

const finalizeSchema = z.object({
  submissionId: z.uuid(),
  storagePath: z.string().max(300),
  thumbnailPath: z.string().max(300).nullable(),
  kind: z.enum(["image", "video"]),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp", "video/mp4", "video/quicktime", "video/webm"]),
  thumbnailMime: z.enum(["image/jpeg", "image/png", "image/webp"]).nullable(),
  originalFilename: z.string().trim().min(1).max(255),
  width: z.number().int().positive().max(20000).nullable(),
  height: z.number().int().positive().max(20000).nullable(),
  durationSeconds: z.number().nonnegative().max(3600).nullable(),
});

/**
 * Called after the browser finished uploading. Verifies the real file type
 * from its first bytes, then records it (the database re-checks ownership,
 * the path, the object's stored size/type and the week's limits).
 */
export async function finalizeMedia(input: unknown): Promise<Result<{ mediaId: string }>> {
  const parsed = finalizeSchema.safeParse(input);
  if (!parsed.success) return fail("invalid", "That upload couldn't be processed.");
  const v = parsed.data;
  if ((v.kind === "image") !== v.mimeType.startsWith("image/")) return fail("invalid", "File type mismatch.");

  const supabase = await getServerSupabase();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return fail("unauthenticated", "Please sign in again.");

  const objects = [v.storagePath, ...(v.thumbnailPath ? [v.thumbnailPath] : [])];
  const fileOk = await verifyUploadedObject(v.storagePath, v.mimeType);
  const thumbOk = !v.thumbnailPath || (await verifyUploadedObject(v.thumbnailPath, v.thumbnailMime ?? "image/webp"));
  if (!fileOk || !thumbOk) {
    await removeObjects(objects);
    return fail("invalid_file", "That file isn't a valid photo or video. Please choose another file.");
  }

  const { data, error } = await registerMedia({
    userId,
    submissionId: v.submissionId,
    storagePath: v.storagePath,
    thumbnailPath: v.thumbnailPath,
    kind: v.kind,
    originalFilename: v.originalFilename,
    width: v.width,
    height: v.height,
    durationSeconds: v.durationSeconds,
  });
  if (error) {
    await removeObjects(objects);
    return fromDb(error);
  }
  refresh(v.submissionId);
  return ok({ mediaId: data });
}

/** Lets the browser clean up an object whose upload or processing failed before it was recorded. */
export async function discardUpload(submissionId: string, paths: string[]): Promise<Result> {
  if (!id.safeParse(submissionId).success) return fail("invalid", "Invalid entry.");
  const valid = paths.filter((p) => typeof p === "string" && p.split("/")[3] === submissionId);
  const supabase = await getServerSupabase();
  // As the user: storage RLS only lets owners delete inside their own editable entry.
  if (valid.length) await supabase.storage.from("submissions").remove(valid);
  return ok(undefined);
}

export async function removeMedia(submissionId: string, mediaId: string): Promise<Result> {
  if (!id.safeParse(mediaId).success) return fail("invalid", "Invalid file.");
  const supabase = await getServerSupabase();
  const { data: paths, error } = await supabase.rpc("remove_submission_media", { p_media: mediaId });
  if (error) return fromDb(error);
  if (paths?.length) await supabase.storage.from("submissions").remove(paths);
  refresh(submissionId);
  return ok(undefined);
}

export async function submitEntry(submissionId: string): Promise<Result> {
  if (!id.safeParse(submissionId).success) return fail("invalid", "Invalid entry.");
  const supabase = await getServerSupabase();
  const { error } = await supabase.rpc("submit_submission", { p_submission: submissionId });
  if (error) return fromDb(error);
  refresh(submissionId);
  return ok(undefined);
}

export async function withdrawEntry(submissionId: string): Promise<Result> {
  if (!id.safeParse(submissionId).success) return fail("invalid", "Invalid entry.");
  const supabase = await getServerSupabase();
  const { error } = await supabase.rpc("withdraw_submission", { p_submission: submissionId });
  if (error) return fromDb(error);
  refresh(submissionId);
  return ok(undefined);
}

const moderateSchema = z.object({
  to: z.enum(["approved", "rejected", "flagged"]),
  reason: z.string().trim().max(500).optional(),
});

export async function moderateEntry(submissionId: string, input: unknown): Promise<Result> {
  if (!id.safeParse(submissionId).success) return fail("invalid", "Invalid entry.");
  const parsed = moderateSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await getServerSupabase();
  const { error } = await supabase.rpc("transition_submission", {
    p_submission: submissionId,
    p_to: parsed.data.to,
    p_reason: parsed.data.reason,
  });
  if (error) return fromDb(error);
  // Approved entries appear in public galleries.
  updateTag(CAMPAIGNS_TAG);
  refresh(submissionId);
  return ok(undefined);
}

const exceptionSchema = z.object({
  weekId: z.uuid(),
  campaignParticipantId: z.uuid(),
  hours: z.coerce.number().int().min(1).max(24 * 14),
  reason: z.string().trim().min(3, "Give a short reason").max(500),
});

export async function grantExtension(input: unknown): Promise<Result> {
  const parsed = exceptionSchema.safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const v = parsed.data;
  const supabase = await getServerSupabase();
  const { error } = await supabase.rpc("grant_submission_exception", {
    p_week: v.weekId,
    p_campaign_participant: v.campaignParticipantId,
    p_expires_at: new Date(Date.now() + v.hours * 3_600_000).toISOString(),
    p_reason: v.reason,
  });
  if (error) return fromDb(error);
  revalidatePath("/admin/participants", "layout");
  return ok(undefined);
}
