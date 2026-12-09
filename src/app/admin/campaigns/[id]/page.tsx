import type { Metadata } from "next";
import { CalendarDays, ClipboardList, Clock, Users } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ClientOnly } from "@/components/shared/client-only";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { requireStaff } from "@/lib/authz/session";
import { formatDateTimeInZone, formatRangeInZone } from "@/lib/datetime";
import { CampaignAssets } from "@/modules/campaigns/components/campaign-assets";
import { CampaignDetailsForm } from "@/modules/campaigns/components/campaign-details-form";
import { currentWeek } from "@/modules/campaigns/lib";
import { getCampaignPermissions, getStaffCampaign } from "@/modules/campaigns/server/queries";

export const metadata: Metadata = { title: "Campaign overview" };

export default async function CampaignOverviewPage({ params }: PageProps<"/admin/campaigns/[id]">) {
  const { id } = await params;
  await requireStaff();
  const [{ campaign, weeks }, perms] = await Promise.all([getStaffCampaign(id), getCampaignPermissions(id)]);
  const tz = campaign.timezone;
  const live = currentWeek(weeks);
  const editable = perms.isAdmin && !["archived", "cancelled"].includes(campaign.status);

  const facts = [
    { icon: CalendarDays, label: "Runs", value: formatRangeInZone(campaign.start_date, campaign.end_date, tz) },
    { icon: ClipboardList, label: "Weeks", value: String(campaign.duration_weeks) },
    {
      icon: Users,
      label: "Registration",
      value: `${formatDateTimeInZone(campaign.registration_opens_at, tz)} → ${formatDateTimeInZone(campaign.registration_closes_at, tz)}`,
    },
    { icon: Clock, label: "This week", value: live ? `Week ${live.week_number}: ${live.theme_title}` : "No week is live" },
  ];

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
      <div className="space-y-6">
        <dl className="grid gap-3 sm:grid-cols-2">
          {facts.map(({ icon: Icon, label, value }) => (
            <div key={label} className="flex gap-3 rounded-xl border bg-card p-4">
              <Icon className="mt-0.5 size-4 shrink-0 text-primary" />
              <div className="min-w-0">
                <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</dt>
                <dd className="text-sm font-medium">{value}</dd>
              </div>
            </div>
          ))}
        </dl>
        <Card>
          <CardHeader>
            <CardTitle>Details</CardTitle>
            <CardDescription>
              {editable ? "Everything shown on the public campaign page." : "Only campaign admins can edit these details."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ClientOnly fallback={<PageSkeleton blocks={2} />}>
              <CampaignDetailsForm campaign={campaign} canEdit={editable} />
            </ClientOnly>
          </CardContent>
        </Card>
      </div>
      <CampaignAssets campaign={campaign} canEdit={editable} />
    </div>
  );
}
