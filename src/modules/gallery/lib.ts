import { z } from "zod";

export const mediaUrl = (mediaId: string, variant: "full" | "thumb" = "full") =>
  variant === "thumb" ? `/media/${mediaId}?v=thumb` : `/media/${mediaId}`;

export const GALLERY_PAGE_SIZE = 24;

export const galleryFiltersSchema = z.object({
  week: z.uuid().optional().catch(undefined),
  type: z.enum(["image", "video"]).optional().catch(undefined),
  q: z.string().trim().max(80).optional().catch(undefined),
});
export type GalleryFilters = z.infer<typeof galleryFiltersSchema>;

export type GalleryCursor = { at: string; id: string };

export type GalleryItem = {
  submission_id: string;
  campaign_week_id: string;
  week_number: number;
  theme_title: string;
  title: string;
  caption: string | null;
  approved_at: string;
  participant_number: string;
  full_name: string;
  avatar_path: string | null;
  cover_media_id: string;
  cover_kind: "image" | "video";
  cover_width: number | null;
  cover_height: number | null;
  media_count: number;
  video_count: number;
};

export type PublicEntry = {
  id: string;
  title: string;
  caption: string | null;
  approved_at: string;
  campaign: { id: string; title: string; slug: string; timezone: string; status: string };
  week: { id: string; week_number: number; theme_title: string; status: string };
  participant: { participant_number: string; full_name: string; avatar_path: string | null };
  media: {
    id: string;
    kind: "image" | "video";
    width: number | null;
    height: number | null;
    duration_seconds: number | null;
    alt_text: string | null;
    mime_type: string;
  }[];
};

export type PublicParticipant = {
  participant_number: string;
  full_name: string;
  avatar_path: string | null;
  bio: string | null;
  registered_at: string;
  campaigns: { id: string; title: string; slug: string; status: string }[];
  entries: {
    id: string;
    title: string;
    approved_at: string;
    campaign_title: string;
    campaign_slug: string;
    week_number: number;
    theme_title: string;
    cover_media_id: string | null;
    cover_kind: "image" | "video" | null;
    media_count: number;
  }[];
};
