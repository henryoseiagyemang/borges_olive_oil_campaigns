import type { Metadata } from "next";
import { requireStaff } from "@/lib/authz/session";
import { WeeksManager } from "@/modules/campaigns/components/weeks-manager";
import { getCampaignPermissions, getStaffCampaign } from "@/modules/campaigns/server/queries";

export const metadata: Metadata = { title: "Weeks & themes" };

export default async function CampaignWeeksPage({ params }: PageProps<"/admin/campaigns/[id]/weeks">) {
  const { id } = await params;
  await requireStaff();
  const [{ campaign, weeks }, perms] = await Promise.all([getStaffCampaign(id), getCampaignPermissions(id)]);
  return (
    <WeeksManager
      campaignId={campaign.id}
      campaignStatus={campaign.status}
      timezone={campaign.timezone}
      weeks={weeks}
      nowIso={new Date().toISOString()}
      canEdit={perms.isAdmin}
    />
  );
}
