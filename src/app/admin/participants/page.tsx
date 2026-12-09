import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { requireStaff } from "@/lib/authz/session";
import { ParticipantFilters } from "@/modules/participants/components/participant-filters";
import { ParticipantsTable } from "@/modules/participants/components/participants-table";
import { participantFiltersSchema } from "@/modules/participants/schemas";
import { listFilterCampaigns, listParticipants } from "@/modules/participants/server/queries";

export const metadata: Metadata = { title: "Participants" };

async function Results({ searchParams }: { searchParams: PageProps<"/admin/participants">["searchParams"] }) {
  await requireStaff();
  const filters = participantFiltersSchema.parse(await searchParams);
  const [{ rows, total }, campaigns] = await Promise.all([listParticipants(filters), listFilterCampaigns()]);
  return (
    <div className="space-y-5">
      <ParticipantFilters campaigns={campaigns} />
      <ParticipantsTable rows={rows} total={total} filters={filters} basePath="/admin/participants" />
    </div>
  );
}

export default function ParticipantsPage({ searchParams }: PageProps<"/admin/participants">) {
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Manage"
        title="Participants"
        description="Everyone taking part in the campaigns you manage. Search by name, email or participant number."
      />
      <Suspense fallback={<PageSkeleton blocks={3} />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
