import "server-only";
import { getServerSupabase } from "@/lib/supabase/server";
import { signMedia } from "@/modules/submissions/server/queries";
import type { MediaItem } from "@/modules/submissions/lib";
import type { ExportPart } from "../lib";

export const LIBRARY_PAGE_SIZE = 48;

export type LibraryFilters = {
  campaign: string;
  week?: string;
  type?: "image" | "video";
  status: "approved" | "pending_review" | "rejected" | "flagged" | "all";
  q?: string;
  page: number;
};

export async function getMediaLibrary(f: LibraryFilters) {
  const supabase = await getServerSupabase();
  const { data, error } = await supabase.rpc("admin_media_library", {
    p_campaign: f.campaign,
    p_week: f.week,
    p_kind: f.type,
    p_statuses: f.status === "all" ? undefined : [f.status],
    p_query: f.q,
    p_limit: LIBRARY_PAGE_SIZE,
    p_offset: (f.page - 1) * LIBRARY_PAGE_SIZE,
  });
  if (error) throw error;
  const signed = await signMedia(
    data.map((r) => ({
      id: r.media_id,
      kind: r.kind,
      storage_path: r.storage_path,
      thumbnail_path: r.thumbnail_path,
      mime_type: r.mime_type,
      size_bytes: r.size_bytes,
      duration_seconds: r.duration_seconds,
      width: r.width,
      height: r.height,
    })) as MediaItem[],
  );
  const byId = new Map(signed.map((m) => [m.id, m]));
  return {
    total: data[0]?.total_count ?? 0,
    totalBytes: Number(data[0]?.total_bytes ?? 0),
    items: data.map((r) => ({
      ...r,
      thumbUrl: byId.get(r.media_id)?.thumbUrl ?? null,
      url: byId.get(r.media_id)?.url ?? null,
    })),
  };
}

export type LibraryItem = Awaited<ReturnType<typeof getMediaLibrary>>["items"][number];

export async function listExports(campaignIds: string[]) {
  const supabase = await getServerSupabase();
  const { data, error } = await supabase
    .from("media_exports")
    .select(
      "id, requested_by, campaign_id, scope, status, file_count, total_bytes, parts, error, created_at, completed_at, expires_at, campaigns(title), campaign_weeks(week_number)",
    )
    .in("campaign_id", campaignIds)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return data.map((e) => ({ ...e, parts: (e.parts as unknown as ExportPart[]) ?? [] }));
}

export type ExportRow = Awaited<ReturnType<typeof listExports>>[number];
