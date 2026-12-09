import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ChevronLeft } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { getPublicCampaign } from "@/modules/campaigns/server/public";
import { LeaderboardView } from "@/modules/leaderboard/components/leaderboard-view";

export async function generateMetadata({ params }: PageProps<"/campaigns/[slug]/leaderboard">): Promise<Metadata> {
  const { slug } = await params;
  const campaign = await getPublicCampaign(slug);
  if (!campaign) notFound();
  return { title: `Leaderboard · ${campaign.title}`, description: `Weekly and overall rankings for ${campaign.title}.` };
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
    <div className="space-y-8">
      <Link href={`/campaigns/${campaign.slug}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" /> {campaign.title}
      </Link>
      <PageHeader eyebrow={campaign.title} title="Leaderboard" description="Who's leading this week and across the whole campaign." />
      <LeaderboardView
        campaignId={campaign.id}
        weeks={campaign.campaign_weeks}
        view={typeof view === "string" ? view : undefined}
        basePath={`/campaigns/${campaign.slug}/leaderboard`}
      />
    </div>
  );
}

export default function LeaderboardPage({ params, searchParams }: PageProps<"/campaigns/[slug]/leaderboard">) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <Suspense fallback={<PageSkeleton blocks={4} />}>
        <Board params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
