import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { CampaignNav } from "@/modules/campaigns/components/campaign-nav";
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
    <>
      <CampaignNav
        slug={campaign.slug}
        title={campaign.title}
        canJoin={campaign.status === "upcoming" || campaign.status === "active"}
      />
      <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 sm:py-14">
        <PageHeader title="Gallery" description={`Every approved entry in ${campaign.title}, newest first.`} />
        <GalleryFilters weeks={weeks} />
        <VotingProvider submissionIds={items.map((i) => i.submission_id)}>
          <GalleryGrid
            key={JSON.stringify(filters)}
            campaignId={campaign.id}
            filters={filters}
            initialItems={items}
            initialCursor={nextCursor}
            votingWeekIds={
              campaign.status === "active"
                ? campaign.campaign_weeks.filter((w) => w.status === "voting").map((w) => w.id)
                : []
            }
          />
        </VotingProvider>
      </div>
    </>
  );
}

export default function GalleryPage({ params, searchParams }: PageProps<"/campaigns/[slug]/gallery">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
          <PageSkeleton blocks={8} grid />
        </div>
      }
    >
      <Gallery params={params} searchParams={searchParams} />
    </Suspense>
  );
}
