import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { requireStaff } from "@/lib/authz/session";
import { CampaignStatusBadge } from "@/modules/campaigns/components/badges";
import { CampaignStatusActions } from "@/modules/campaigns/components/campaign-status-actions";
import { CAMPAIGN_STATUS, campaignIsPublic } from "@/modules/campaigns/lib";
import { getCampaignPermissions, getStaffCampaign } from "@/modules/campaigns/server/queries";
import { CampaignTabs } from "./campaign-tabs";

async function CampaignHeader({ params }: { params: LayoutProps<"/admin/campaigns/[id]">["params"] }) {
  const { id } = await params;
  await requireStaff();
  const [{ campaign }, perms] = await Promise.all([getStaffCampaign(id), getCampaignPermissions(id)]);
  return (
    <div className="space-y-5">
      <Link
        href="/admin/campaigns"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-4" /> All campaigns
      </Link>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-semibold text-balance">{campaign.title}</h1>
            <CampaignStatusBadge status={campaign.status} />
          </div>
          <p className="text-sm text-muted-foreground">{CAMPAIGN_STATUS[campaign.status].description}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {campaignIsPublic(campaign.status) && (
            <Button asChild variant="ghost">
              <Link href={`/campaigns/${campaign.slug}`} target="_blank">
                View public page <ExternalLink />
              </Link>
            </Button>
          )}
          <CampaignStatusActions
            campaignId={campaign.id}
            status={campaign.status}
            canManage={perms.isAdmin}
            canDelete={perms.isSuperAdmin}
          />
        </div>
      </div>
      <CampaignTabs campaignId={campaign.id} />
    </div>
  );
}

export default function CampaignLayout({ children, params }: LayoutProps<"/admin/campaigns/[id]">) {
  return (
    <div className="space-y-8">
      <Suspense
        fallback={
          <div className="space-y-4">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-9 w-72" />
            <Skeleton className="h-10 w-full" />
          </div>
        }
      >
        <CampaignHeader params={params} />
      </Suspense>
      {children}
    </div>
  );
}
