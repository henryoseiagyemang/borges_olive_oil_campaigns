import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { z } from "zod";
import { FileSpreadsheet, FileText, Lock } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { requireStaff } from "@/lib/authz/session";
import { cn } from "@/lib/utils";
import { REPORT_KEYS, REPORTS } from "@/modules/analytics/reports";
import { getCampaignPermissions } from "@/modules/campaigns/server/queries";
import { listFilterCampaigns } from "@/modules/participants/server/queries";

export const metadata: Metadata = { title: "Reports" };

async function Reports({ searchParams }: { searchParams: PageProps<"/admin/reports">["searchParams"] }) {
  await requireStaff();
  const { campaign: raw } = await searchParams;
  const campaigns = await listFilterCampaigns();
  const campaignId = z.uuid().safeParse(raw).success && campaigns.some((c) => c.id === raw) ? (raw as string) : campaigns[0]?.id;
  if (!campaignId) {
    return (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <FileText />
          </EmptyMedia>
          <EmptyTitle>No campaigns yet</EmptyTitle>
          <EmptyDescription>Reports become available once you manage a campaign.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  const perms = await getCampaignPermissions(campaignId);
  const tab = (active: boolean) =>
    cn("rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap", active ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground");

  return (
    <div className="space-y-6">
      {campaigns.length > 1 && (
        <nav aria-label="Campaign" className="flex max-w-full gap-1 overflow-x-auto rounded-lg bg-muted p-1 md:w-fit">
          {campaigns.map((c) => (
            <Link key={c.id} href={`/admin/reports?campaign=${c.id}`} className={tab(c.id === campaignId)} aria-current={c.id === campaignId ? "page" : undefined}>
              {c.title}
            </Link>
          ))}
        </nav>
      )}
      {!perms.isAdmin ? (
        <p className="flex items-center gap-2 rounded-xl border bg-muted/50 px-4 py-3 text-sm">
          <Lock className="size-4" /> Reports contain participants&apos; personal details, so only campaign administrators can download them.
        </p>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {REPORT_KEYS.map((key) => (
              <Card key={key}>
                <CardHeader>
                  <CardTitle>{REPORTS[key].label}</CardTitle>
                  <CardDescription>{REPORTS[key].description}</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-2">
                  <Button asChild size="sm">
                    <a href={`/api/reports/${key}?campaign=${campaignId}&format=xlsx`} download>
                      <FileSpreadsheet /> Excel
                    </a>
                  </Button>
                  <Button asChild size="sm" variant="outline">
                    <a href={`/api/reports/${key}?campaign=${campaignId}&format=csv`} download>
                      <FileText /> CSV
                    </a>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Reports include personal data (names, emails, phone numbers). Each download is recorded in the audit log. Store and share
            files securely.
          </p>
        </>
      )}
    </div>
  );
}

export default function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Manage" title="Reports" description="Download campaign data as Excel or CSV." />
      <Suspense fallback={<PageSkeleton blocks={5} grid />}>
        <Reports searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
