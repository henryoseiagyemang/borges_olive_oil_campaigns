import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { requireStaff } from "@/lib/authz/session";
import { getStaffCampaign } from "@/modules/campaigns/server/queries";
import { LeaderboardView } from "@/modules/leaderboard/components/leaderboard-view";

export const metadata: Metadata = { title: "Campaign leaderboard" };

async function Board({
  params,
  searchParams,
}: {
  params: PageProps<"/admin/campaigns/[id]/leaderboard">["params"];
  searchParams: PageProps<"/admin/campaigns/[id]/leaderboard">["searchParams"];
}) {
  const { id } = await params;
  await requireStaff();
  const { campaign, weeks } = await getStaffCampaign(id);
  const { view } = await searchParams;
  return (
    <LeaderboardView
      campaignId={campaign.id}
      weeks={weeks}
      view={typeof view === "string" ? view : undefined}
      basePath={`/admin/campaigns/${campaign.id}/leaderboard`}
    />
  );
}

export default function CampaignLeaderboardPage({ params, searchParams }: PageProps<"/admin/campaigns/[id]/leaderboard">) {
  return (
    <Suspense fallback={<PageSkeleton blocks={4} />}>
      <Board params={params} searchParams={searchParams} />
    </Suspense>
  );
}
