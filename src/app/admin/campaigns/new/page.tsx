import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { ClientOnly } from "@/components/shared/client-only";
import { requireSuperAdmin } from "@/lib/authz/session";
import { getPublicSettings } from "@/lib/platform-settings";
import { CreateCampaignForm } from "@/modules/campaigns/components/create-campaign-form";

export const metadata: Metadata = { title: "New campaign" };

export default async function NewCampaignPage() {
  await requireSuperAdmin();
  const { defaultTimezone } = await getPublicSettings();
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Campaigns"
        title="New campaign"
        description="Creates a draft with one theme per week. Nothing is public until you publish it."
      />
      <ClientOnly fallback={<PageSkeleton blocks={2} />}>
        <CreateCampaignForm defaultTimezone={defaultTimezone} />
      </ClientOnly>
    </div>
  );
}
