"use server";

import { z } from "zod";
import { galleryFiltersSchema, type GalleryCursor, type GalleryItem } from "./lib";
import { getGalleryPage, getPublicEntry } from "./server/public";

const input = z.object({
  campaignId: z.uuid(),
  filters: galleryFiltersSchema,
  cursor: z.object({ at: z.iso.datetime({ offset: true }), id: z.uuid() }),
});

/** Next page for infinite scroll (public data, served from the same cache as the page). */
export async function loadGalleryPage(raw: unknown): Promise<{ items: GalleryItem[]; nextCursor: GalleryCursor | null }> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { items: [], nextCursor: null };
  return getGalleryPage(parsed.data.campaignId, parsed.data.filters, parsed.data.cursor);
}

/** Full public entry for the gallery lightbox. */
export async function loadPublicEntry(id: unknown) {
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return null;
  return getPublicEntry(parsed.data);
}
