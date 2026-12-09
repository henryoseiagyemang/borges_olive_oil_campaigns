import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getPublicSupabase } from "@/lib/supabase/public";
import { CAMPAIGNS_TAG } from "@/modules/campaigns/server/public";
import {
  GALLERY_PAGE_SIZE,
  type GalleryCursor,
  type GalleryFilters,
  type GalleryItem,
  type PublicEntry,
  type PublicParticipant,
} from "../lib";

/**
 * Cached public reads (anon role). Tagged with the campaigns tag, which
 * moderation and admin actions refresh, so approvals show up immediately.
 */
export async function getGalleryPage(
  campaignId: string,
  filters: GalleryFilters,
  cursor?: GalleryCursor,
  limit = GALLERY_PAGE_SIZE,
): Promise<{ items: GalleryItem[]; nextCursor: GalleryCursor | null }> {
  "use cache";
  cacheTag(CAMPAIGNS_TAG, `gallery:${campaignId}`);
  cacheLife("minutes");
  const { data, error } = await getPublicSupabase().rpc("public_gallery", {
    p_campaign: campaignId,
    p_week: filters.week,
    p_kind: filters.type,
    p_query: filters.q,
    p_before_at: cursor?.at,
    p_before_id: cursor?.id,
    p_limit: limit + 1,
  });
  if (error) throw error;
  const rows = data as unknown as GalleryItem[];
  const items = rows.slice(0, limit);
  const last = items.at(-1);
  return {
    items,
    nextCursor: rows.length > limit && last ? { at: last.approved_at, id: last.submission_id } : null,
  };
}

export async function getPublicEntry(id: string): Promise<PublicEntry | null> {
  "use cache";
  cacheTag(CAMPAIGNS_TAG, `entry:${id}`);
  cacheLife("minutes");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await getPublicSupabase().rpc("public_entry", { p_submission: id });
  if (error) throw error;
  return (data as unknown as PublicEntry) ?? null;
}

export async function getPublicParticipant(number: string): Promise<PublicParticipant | null> {
  "use cache";
  cacheTag(CAMPAIGNS_TAG, `participant:${number.toUpperCase()}`);
  cacheLife("minutes");
  if (!/^BRG-\d{6}$/i.test(number)) return null;
  const { data, error } = await getPublicSupabase().rpc("public_participant", { p_number: number });
  if (error) throw error;
  return (data as unknown as PublicParticipant) ?? null;
}
