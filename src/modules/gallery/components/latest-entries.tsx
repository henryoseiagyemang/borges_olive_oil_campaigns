import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getGalleryPage } from "../server/public";
import { EntryCardContent } from "./entry-card";

/** Strip of the newest approved entries with a link to the full gallery. Renders nothing when empty. */
export async function LatestEntries({
  campaignId,
  slug,
  title = "Latest entries",
  limit = 4,
}: {
  campaignId: string;
  slug: string;
  title?: string;
  limit?: number;
}) {
  const { items } = await getGalleryPage(campaignId, {}, undefined, limit);
  if (items.length === 0) return null;
  return (
    <section aria-label={title} className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <h2 className="text-3xl font-semibold">{title}</h2>
        <Link href={`/campaigns/${slug}/gallery`} className="group inline-flex items-center gap-1 text-sm font-medium text-primary">
          View gallery
          <ArrowRight className="size-4 transition-transform duration-200 ease-(--ease-out-strong) group-hover:translate-x-0.5" aria-hidden />
        </Link>
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
        {items.map((item) => (
          <li key={item.submission_id}>
            <Link
              href={`/entries/${item.submission_id}`}
              className="group lift block overflow-hidden rounded-2xl border bg-card focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <EntryCardContent item={item} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
