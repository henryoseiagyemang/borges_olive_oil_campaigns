import "server-only";
import { zipSync, strToU8, type Zippable } from "fflate";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/env.server";
import { publicEnv } from "@/lib/env";
import type { Json } from "@/types/database";
import { EXPORT_TTL_DAYS, planParts, toCsv, zipPathFor, type ExportPart, type ManifestFile } from "../lib";

const STEP_BUDGET_MS = 200_000; // leave headroom under the 300 s function limit
const MAX_ATTEMPTS = 25;

/**
 * Processes an export for up to ~200 s: plans parts on first run, then builds
 * pending ZIP parts one at a time (≤ 45 MB each, stored uncompressed because
 * photos/videos are already compressed), uploads them and records progress.
 * Returns whether more work remains (caller re-invokes in a fresh request).
 */
export async function runExportStep(exportId: string): Promise<{ more: boolean }> {
  const started = Date.now();
  const admin = getAdminSupabase();

  const { data: claimed } = await admin.rpc("claim_media_export", { p_export: exportId, p_lease_seconds: 290 });
  const job = claimed as { id: string | null; parts: ExportPart[]; attempts: number; requested_by: string; campaign_id: string } | null;
  if (!job?.id) return { more: false }; // finished, or another runner holds the lease

  const fail = async (message: string) => {
    await admin.from("media_exports").update({ status: "failed", error: message, lease_until: null }).eq("id", exportId);
    await admin.rpc("emit_notification", {
      p_user: job.requested_by,
      p_type: "export_ready",
      p_title: "Your media export failed",
      p_body: message,
      p_link: "/admin/media/exports",
    });
  };
  if (job.attempts > MAX_ATTEMPTS) {
    await fail("The export stopped after too many attempts. Try a smaller selection.");
    return { more: false };
  }

  try {
    const { data: manifestData, error: manifestError } = await admin.rpc("media_export_manifest", { p_export: exportId });
    if (manifestError) throw manifestError;
    const manifest = manifestData as unknown as ManifestFile[];
    if (manifest.length === 0) {
      await fail("There are no files left to export (they may have been removed).");
      return { more: false };
    }
    const byId = new Map(manifest.map((f) => [f.media_id, f]));

    let parts = job.parts;
    if (!parts?.length) {
      parts = planParts(manifest);
      await admin
        .from("media_exports")
        .update({
          parts: parts as unknown as NonNullable<Json>,
          file_count: manifest.length,
          total_bytes: manifest.reduce((a, f) => a + Number(f.size_bytes), 0),
        })
        .eq("id", exportId);
    }

    for (const part of parts) {
      if (part.status === "done") continue;
      if (Date.now() - started > STEP_BUDGET_MS) break;

      const files: Zippable = {};
      const taken = new Set<string>();
      const partRows: (ManifestFile & { zip_path: string; part: number })[] = [];
      for (const id of part.media_ids) {
        const f = byId.get(id);
        if (!f) continue; // removed since planning
        const { data, error } = await admin.storage.from("submissions").download(f.storage_path);
        if (error || !data) throw new Error(`Couldn't read ${f.original_filename}`);
        const zipPath = zipPathFor(f, taken);
        files[zipPath] = [new Uint8Array(await data.arrayBuffer()), { level: 0 }];
        partRows.push({ ...f, zip_path: zipPath, part: part.n });
      }
      if (part.n === 1) {
        // Full manifest (all parts) travels with part 1.
        const all = parts.flatMap((p) =>
          p.media_ids.flatMap((id) => {
            const f = byId.get(id);
            return f ? [{ ...f, part: p.n }] : [];
          }),
        );
        files["manifest.csv"] = [
          strToU8(
            toCsv(all, [
              "part",
              "week_number",
              "theme_title",
              "participant_number",
              "full_name",
              "submission_title",
              "submission_status",
              "original_filename",
              "mime_type",
              "size_bytes",
              "uploaded_at",
            ]),
          ),
          { level: 6 },
        ];
      }

      const zip = zipSync(files);
      const path = `${exportId}/part-${String(part.n).padStart(2, "0")}.zip`;
      const { error: uploadError } = await admin.storage
        .from("exports")
        .upload(path, new Blob([zip], { type: "application/zip" }), { contentType: "application/zip", upsert: true });
      if (uploadError) throw new Error("Couldn't store the ZIP file");

      part.status = "done";
      part.path = path;
      part.size = zip.byteLength;
      await admin.from("media_exports").update({ parts: parts as unknown as NonNullable<Json> }).eq("id", exportId);
    }

    const remaining = parts.some((p) => p.status !== "done");
    if (remaining) {
      await admin.from("media_exports").update({ lease_until: null }).eq("id", exportId);
      return { more: true };
    }

    await admin
      .from("media_exports")
      .update({
        status: "ready",
        lease_until: null,
        completed_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + EXPORT_TTL_DAYS * 86_400_000).toISOString(),
        error: null,
      })
      .eq("id", exportId);
    await admin.rpc("emit_notification", {
      p_user: job.requested_by,
      p_type: "export_ready",
      p_title: "Your media export is ready",
      p_body: `${manifest.length} files in ${parts.length} ZIP file${parts.length === 1 ? "" : "s"}. Downloads expire in ${EXPORT_TTL_DAYS} days.`,
      p_link: "/admin/media/exports",
    });
    return { more: false };
  } catch (error) {
    // Release the lease; the next run retries from the first unfinished part.
    await admin
      .from("media_exports")
      .update({ lease_until: null, error: error instanceof Error ? error.message : "Export step failed" })
      .eq("id", exportId);
    return { more: job.attempts < MAX_ATTEMPTS };
  }
}

/**
 * Starts the next step in a NEW request (fresh time budget). Fire-and-forget:
 * the job route answers immediately and does the work after responding.
 */
export async function kickExport(exportId: string) {
  try {
    await fetch(`${publicEnv.NEXT_PUBLIC_APP_URL}/api/jobs/media-export`, {
      method: "POST",
      headers: { Authorization: `Bearer ${serverEnv().JOBS_SECRET}`, "Content-Type": "application/json" },
      body: JSON.stringify({ exportId }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    // Picked up again by the export history page (stalled jobs are resumed there).
  }
}

/** Removes expired export files and marks them expired. */
export async function cleanupExpiredExports() {
  const admin = getAdminSupabase();
  const { data } = await admin
    .from("media_exports")
    .select("id, parts")
    .eq("status", "ready")
    .lt("expires_at", new Date().toISOString())
    .limit(50);
  for (const e of data ?? []) {
    const paths = ((e.parts as unknown as ExportPart[]) ?? []).flatMap((p) => (p.path ? [p.path] : []));
    if (paths.length) await admin.storage.from("exports").remove(paths);
    await admin.from("media_exports").update({ status: "expired" }).eq("id", e.id);
  }
}

/** Jobs that are queued/processing but nobody is working on (e.g. a server restart). */
export async function findStalledExports(campaignIds: string[]) {
  if (campaignIds.length === 0) return [];
  const { data } = await getAdminSupabase()
    .from("media_exports")
    .select("id, lease_until, updated_at")
    .in("campaign_id", campaignIds)
    .in("status", ["queued", "processing"]);
  const now = Date.now();
  return (data ?? [])
    .filter((e) => (!e.lease_until || new Date(e.lease_until).getTime() < now) && now - new Date(e.updated_at).getTime() > 20_000)
    .map((e) => e.id);
}
