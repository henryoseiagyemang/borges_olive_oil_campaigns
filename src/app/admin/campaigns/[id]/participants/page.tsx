import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { requireStaff } from "@/lib/authz/session";
import { ParticipantFilters } from "@/modules/participants/components/participant-filters";
import { ParticipantsTable } from "@/modules/participants/components/participants-table";
import { participantFiltersSchema } from "@/modules/participants/schemas";
import { listParticipants } from "@/modules/participants/server/queries";
import { getStaffCampaign } from "@/modules/campaigns/server/queries";

export const metadata: Metadata = { title: "Campaign participants" };

async function Results({
  params,
  searchParams,
}: {
  params: PageProps<"/admin/campaigns/[id]/participants">["params"];
  searchParams: PageProps<"/admin/campaigns/[id]/participants">["searchParams"];
}) {
  const { id } = await params;
  await requireStaff();
  const { campaign } = await getStaffCampaign(id);
  const filters = { ...participantFiltersSchema.parse(await searchParams), campaign: campaign.id };
  const { rows, total } = await listParticipants(filters);
  return (
    <div className="space-y-5">
      <ParticipantFilters campaigns={[]} lockedCampaignId={campaign.id} />
      <ParticipantsTable
        rows={rows}
        total={total}
        filters={{ ...filters, campaign: undefined }}
        basePath={`/admin/campaigns/${campaign.id}/participants`}
      />
    </div>
  );
}

export default function CampaignParticipantsPage({ params, searchParams }: PageProps<"/admin/campaigns/[id]/participants">) {
  return (
    <Suspense fallback={<PageSkeleton blocks={3} />}>
      <Results params={params} searchParams={searchParams} />
    </Suspense>
  );
}
