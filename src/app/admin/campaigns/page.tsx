import Link from "next/link";
import type { Metadata } from "next";
import { Flag, Plus } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireStaff } from "@/lib/authz/session";
import { formatRangeInZone } from "@/lib/datetime";
import { campaignAssetUrl } from "@/lib/storage";
import { CampaignStatusBadge } from "@/modules/campaigns/components/badges";
import { listStaffCampaigns } from "@/modules/campaigns/server/queries";

export const metadata: Metadata = { title: "Campaigns" };

export default async function CampaignsPage() {
  const user = await requireStaff();
  const campaigns = await listStaffCampaigns();

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Manage"
        title="Campaigns"
        description={user.isSuperAdmin ? "Every campaign on the platform." : "Campaigns you're assigned to."}
        actions={
          user.isSuperAdmin && (
            <Button asChild size="lg">
              <Link href="/admin/campaigns/new">
                <Plus /> New campaign
              </Link>
            </Button>
          )
        }
      />

      {campaigns.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Flag />
            </EmptyMedia>
            <EmptyTitle>No campaigns yet</EmptyTitle>
            <EmptyDescription>
              {user.isSuperAdmin
                ? "Create the first campaign. It starts as a draft that only staff can see."
                : "You haven't been assigned to a campaign yet."}
            </EmptyDescription>
          </EmptyHeader>
          {user.isSuperAdmin && (
            <EmptyContent>
              <Button asChild>
                <Link href="/admin/campaigns/new">
                  <Plus /> New campaign
                </Link>
              </Button>
            </EmptyContent>
          )}
        </Empty>
      ) : (
        <Card className="overflow-hidden p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Campaign</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden md:table-cell">Dates</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Weeks</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {campaigns.map((c) => {
                const thumb = campaignAssetUrl(c.thumbnail_path);
                return (
                  <TableRow key={c.id} className="relative">
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <span className="size-10 shrink-0 overflow-hidden rounded-lg bg-brand-yellow/40">
                          {thumb && (
                            // eslint-disable-next-line @next/next/no-img-element -- small admin thumbnail from public bucket
                            <img src={thumb} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <Link
                            href={`/admin/campaigns/${c.id}`}
                            className="font-medium after:absolute after:inset-0 hover:underline"
                          >
                            {c.title}
                          </Link>
                          <p className="truncate text-xs text-muted-foreground">/{c.slug}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <CampaignStatusBadge status={c.status} />
                    </TableCell>
                    <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                      {formatRangeInZone(c.start_date, c.end_date)}
                    </TableCell>
                    <TableCell className="hidden text-right tabular sm:table-cell">{c.duration_weeks}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}
