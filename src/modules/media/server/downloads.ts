import "server-only";
import { after } from "next/server";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { getServerSupabase } from "@/lib/supabase/server";
import { fail, ok, type Result } from "@/lib/errors";
import { slug, type ExportPart } from "../lib";
import { kickExport, runExportStep } from "./export-runner";

/**
 * Download links for a finished export. The caller's session must be able to
 * see the export (RLS: requester or campaign admin); only then are 5-minute
 * signed URLs issued with the service role (the bucket has no user access).
 */
export async function getExportDownloadUrls(exportId: string): Promise<Result<{ n: number; url: string; size: number | null }[]>> {
  const supabase = await getServerSupabase();
  const { data: row } = await supabase
    .from("media_exports")
    .select("id, status, parts, expires_at, campaigns(slug)")
    .eq("id", exportId)
    .maybeSingle();
  if (!row) return fail("not_found", "Export not found.");
  if (row.status !== "ready" || (row.expires_at && new Date(row.expires_at) < new Date())) {
    return fail("unavailable", "This export isn't available to download.");
  }
  const parts = (row.parts as unknown as ExportPart[]).filter((p) => p.path);
  const base = slug(row.campaigns?.slug ?? "export");
  const admin = getAdminSupabase();
  const links = await Promise.all(
    parts.map(async (p) => {
      const { data } = await admin.storage
        .from("exports")
        .createSignedUrl(p.path!, 300, { download: `${base}-part-${String(p.n).padStart(2, "0")}-of-${String(parts.length).padStart(2, "0")}.zip` });
      return data ? { n: p.n, url: data.signedUrl, size: p.size } : null;
    }),
  );
  return ok(links.filter((l): l is NonNullable<typeof l> => l !== null));
}

/** Restarts stalled exports the caller is allowed to see. Returns false if none were visible. */
export async function resumeExports(exportIds: string[]) {
  if (exportIds.length === 0) return false;
  const supabase = await getServerSupabase();
  const { data } = await supabase.from("media_exports").select("id").in("id", exportIds).in("status", ["queued", "processing"]);
  if (!data?.length) return false;
  after(async () => {
    for (const { id } of data) {
      const { more } = await runExportStep(id);
      if (more) await kickExport(id);
    }
  });
  return true;
}
