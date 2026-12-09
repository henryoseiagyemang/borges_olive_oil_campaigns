import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { CampaignNav } from "@/modules/campaigns/components/campaign-nav";
import { getPublicCampaign } from "@/modules/campaigns/server/public";
import { LeaderboardView } from "@/modules/leaderboard/components/leaderboard-view";

export async function generateMetadata({ params }: PageProps<"/campaigns/[slug]/leaderboard">): Promise<Metadata> {
  const { slug } = await params;
  const campaign = await getPublicCampaign(slug);
  if (!campaign) notFound();
  return {
    title: `Leaderboard · ${campaign.title}`,
    description: `Weekly and overall rankings for ${campaign.title}.`,
  };
}

async function Board({
  params,
  searchParams,
}: {
  params: PageProps<"/campaigns/[slug]/leaderboard">["params"];
  searchParams: PageProps<"/campaigns/[slug]/leaderboard">["searchParams"];
}) {
  const { slug } = await params;
  const campaign = await getPublicCampaign(slug);
  if (!campaign) notFound();
  const { view } = await searchParams;
  return (
    <>
      <CampaignNav
        slug={campaign.slug}
        title={campaign.title}
        canJoin={campaign.status === "upcoming" || campaign.status === "active"}
      />
      <div className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6 sm:py-14">
        <PageHeader
          title="Leaderboard"
          description={`Who's leading ${campaign.title} this week and across the whole campaign.`}
        />
        <LeaderboardView
          campaignId={campaign.id}
          weeks={campaign.campaign_weeks}
          view={typeof view === "string" ? view : undefined}
          basePath={`/campaigns/${campaign.slug}/leaderboard`}
        />
      </div>
    </>
  );
}

export default function LeaderboardPage({ params, searchParams }: PageProps<"/campaigns/[slug]/leaderboard">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
          <PageSkeleton blocks={4} />
        </div>
      }
    >
      <Board params={params} searchParams={searchParams} />
    </Suspense>
  );
}
