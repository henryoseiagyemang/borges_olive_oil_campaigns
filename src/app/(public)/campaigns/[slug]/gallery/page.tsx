import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ChevronLeft } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { getPublicCampaign } from "@/modules/campaigns/server/public";
import { GalleryFilters } from "@/modules/gallery/components/gallery-filters";
import { GalleryGrid } from "@/modules/gallery/components/gallery-grid";
import { galleryFiltersSchema } from "@/modules/gallery/lib";
import { getGalleryPage } from "@/modules/gallery/server/public";
import { VotingProvider } from "@/modules/voting/components/voting-provider";

export async function generateMetadata({ params }: PageProps<"/campaigns/[slug]/gallery">): Promise<Metadata> {
  const { slug } = await params;
  const campaign = await getPublicCampaign(slug);
  if (!campaign) notFound();
  return { title: `Gallery · ${campaign.title}`, description: `Entries for ${campaign.title}: ${campaign.topic}` };
}

async function Gallery({
  params,
  searchParams,
}: {
  params: PageProps<"/campaigns/[slug]/gallery">["params"];
  searchParams: PageProps<"/campaigns/[slug]/gallery">["searchParams"];
}) {
  const { slug } = await params;
  const campaign = await getPublicCampaign(slug);
  if (!campaign) notFound();
  const filters = galleryFiltersSchema.parse(await searchParams);
  const { items, nextCursor } = await getGalleryPage(campaign.id, filters);
  const weeks = campaign.campaign_weeks.filter((w) => w.status !== "scheduled");

  return (
    <div className="space-y-8">
      <Link
        href={`/campaigns/${campaign.slug}`}
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-4" /> {campaign.title}
      </Link>
      <PageHeader eyebrow={campaign.title} title="Gallery" description="Every approved entry, newest first." />
      <GalleryFilters weeks={weeks} />
      <VotingProvider submissionIds={items.map((i) => i.submission_id)}>
        <GalleryGrid
          key={JSON.stringify(filters)}
          campaignId={campaign.id}
          filters={filters}
          initialItems={items}
          initialCursor={nextCursor}
          votingWeekIds={
            campaign.status === "active" ? campaign.campaign_weeks.filter((w) => w.status === "voting").map((w) => w.id) : []
          }
        />
      </VotingProvider>
    </div>
  );
}

export default function GalleryPage({ params, searchParams }: PageProps<"/campaigns/[slug]/gallery">) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <Suspense fallback={<PageSkeleton blocks={8} grid />}>
        <Gallery params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
