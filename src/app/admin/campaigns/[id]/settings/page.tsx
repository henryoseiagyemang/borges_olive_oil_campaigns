import type { Metadata } from "next";
import { requireStaff } from "@/lib/authz/session";
import { SettingsForm } from "@/modules/campaigns/components/settings-form";
import { getCampaignPermissions, getStaffCampaign } from "@/modules/campaigns/server/queries";

export const metadata: Metadata = { title: "Campaign settings" };

export default async function CampaignSettingsPage({ params }: PageProps<"/admin/campaigns/[id]/settings">) {
  const { id } = await params;
  await requireStaff();
  const [{ campaign, settings }, perms] = await Promise.all([getStaffCampaign(id), getCampaignPermissions(id)]);
  const finished = ["archived", "cancelled"].includes(campaign.status);
  return (
    <div className="max-w-3xl">
      <SettingsForm
        settings={settings}
        canEditVoting={perms.canEditVoting && !finished}
        canEditMedia={perms.isAdmin && !finished}
        isSuperAdmin={perms.isSuperAdmin}
      />
    </div>
  );
}
