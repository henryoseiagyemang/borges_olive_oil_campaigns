"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getServerSupabase } from "@/lib/supabase/server";
import { fail, fromDb, ok, type Result } from "@/lib/errors";
import { safeFilename } from "./lib";
import { getExportDownloadUrls, resumeExports } from "./server/downloads";
import { kickExport, runExportStep } from "./server/export-runner";

const requestSchema = z.object({
  campaignId: z.uuid(),
  scope: z.enum(["campaign", "week", "selection"]),
  weekId: z.uuid().optional(),
  mediaIds: z.array(z.uuid()).max(5000).optional(),
  statuses: z.array(z.enum(["approved", "pending_review", "rejected", "flagged"])).min(1).optional(),
});

/** Queues an export and starts processing it after the response is sent. */
export async function requestExport(input: unknown): Promise<Result<{ id: string }>> {
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) return fail("invalid", "That export request isn't valid.");
  const v = parsed.data;
  const supabase = await getServerSupabase();
  const { data, error } = await supabase.rpc("request_media_export", {
    p_campaign: v.campaignId,
    p_scope: v.scope,
    p_week: v.weekId,
    p_media_ids: v.mediaIds,
    p_statuses: v.statuses,
  });
  if (error) return fromDb(error);
  after(async () => {
    const { more } = await runExportStep(data);
    if (more) await kickExport(data);
  });
  revalidatePath("/admin/media/exports");
  return ok({ id: data });
}

/** Short-lived signed URL to download one original file (staff or owner, via storage RLS). */
export async function getMediaDownloadUrl(mediaId: string): Promise<Result<{ url: string }>> {
  if (!z.uuid().safeParse(mediaId).success) return fail("invalid", "Invalid file.");
  const supabase = await getServerSupabase();
  const { data: media } = await supabase
    .from("submission_media")
    .select("storage_path, original_filename")
    .eq("id", mediaId)
    .maybeSingle();
  if (!media) return fail("not_found", "File not found.");
  const { data, error } = await supabase.storage
    .from("submissions")
    .createSignedUrl(media.storage_path, 300, { download: safeFilename(media.original_filename) });
  if (error || !data) return fail("unknown", "Couldn't prepare the download.");
  return ok({ url: data.signedUrl });
}

export async function getExportDownloads(exportId: string): Promise<Result<{ n: number; url: string; size: number | null }[]>> {
  if (!z.uuid().safeParse(exportId).success) return fail("invalid", "Invalid export.");
  return getExportDownloadUrls(exportId);
}

export async function resumeExport(exportId: string): Promise<Result> {
  if (!z.uuid().safeParse(exportId).success) return fail("invalid", "Invalid export.");
  const resumed = await resumeExports([exportId]);
  return resumed ? ok(undefined) : fail("forbidden", "You can't resume this export.");
}

