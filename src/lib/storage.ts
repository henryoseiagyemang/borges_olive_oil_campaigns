import { publicEnv } from "@/lib/env";

export const CAMPAIGN_ASSETS_BUCKET = "campaign-assets";
export const ASSET_MAX_BYTES = 10 * 1024 * 1024;
export const ASSET_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/** Public URL for an object in the public campaign-assets bucket (banners, thumbnails, theme images). */
export function campaignAssetUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  return `${publicEnv.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${CAMPAIGN_ASSETS_BUCKET}/${encoded}`;
}

export const AVATARS_BUCKET = "avatars";
export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;

/** Public URL for a profile picture in the public avatars bucket. */
export function avatarUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  return `${publicEnv.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${AVATARS_BUCKET}/${encoded}`;
}
