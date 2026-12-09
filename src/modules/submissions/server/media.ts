import "server-only";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { mimeMatches, sniffMime } from "@/lib/media/sniff";

/**
 * Reads the first bytes of an uploaded object (range request through a
 * 60-second signed URL) and checks they match the declared type.
 * On mismatch the object is deleted so it can never be served.
 */
export async function verifyUploadedObject(path: string, declaredMime: string): Promise<boolean> {
  const admin = getAdminSupabase();
  const { data, error } = await admin.storage.from("submissions").createSignedUrl(path, 60);
  if (error || !data) return false;
  const res = await fetch(data.signedUrl, { headers: { Range: "bytes=0-63" }, cache: "no-store" });
  if (!res.ok) return false;
  const bytes = new Uint8Array(await res.arrayBuffer()).slice(0, 64);
  const ok = mimeMatches(declaredMime, sniffMime(bytes));
  if (!ok) await admin.storage.from("submissions").remove([path]);
  return ok;
}

export async function registerMedia(args: {
  userId: string;
  submissionId: string;
  storagePath: string;
  thumbnailPath: string | null;
  kind: "image" | "video";
  originalFilename: string;
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
}) {
  return getAdminSupabase().rpc("register_submission_media", {
    p_user: args.userId,
    p_submission: args.submissionId,
    p_storage_path: args.storagePath,
    // SQL accepts null (no thumbnail); the generated type marks it required.
    p_thumbnail_path: args.thumbnailPath as string,
    p_kind: args.kind,
    p_original_filename: args.originalFilename,
    p_width: args.width ?? undefined,
    p_height: args.height ?? undefined,
    p_duration_seconds: args.durationSeconds ?? undefined,
  });
}

/** Best-effort cleanup of objects that were uploaded but rejected. */
export async function removeObjects(paths: string[]) {
  if (paths.length) await getAdminSupabase().storage.from("submissions").remove(paths);
}
