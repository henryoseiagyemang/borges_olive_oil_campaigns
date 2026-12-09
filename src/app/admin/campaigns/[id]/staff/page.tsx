import type { Metadata } from "next";
import { requireStaff } from "@/lib/authz/session";
import { StaffManager } from "@/modules/campaigns/components/staff-manager";
import { getCampaignPermissions, getStaffCampaign, listCampaignStaff } from "@/modules/campaigns/server/queries";

export const metadata: Metadata = { title: "Campaign staff" };

export default async function CampaignStaffPage({ params }: PageProps<"/admin/campaigns/[id]/staff">) {
  const { id } = await params;
  await requireStaff();
  const [{ campaign }, perms, staff] = await Promise.all([
    getStaffCampaign(id),
    getCampaignPermissions(id),
    listCampaignStaff(id),
  ]);
  return <StaffManager campaignId={campaign.id} staff={staff} canManage={perms.isSuperAdmin} />;
}
