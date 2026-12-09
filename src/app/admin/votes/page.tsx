import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { z } from "zod";
import { Ban, Fingerprint, ShieldAlert, ThumbsUp, Vote } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { StatCard } from "@/components/shared/stat-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { requireStaff } from "@/lib/authz/session";
import { cn } from "@/lib/utils";
import { getCampaignPermissions } from "@/modules/campaigns/server/queries";
import { listFilterCampaigns } from "@/modules/participants/server/queries";
import { VOTE_MESSAGES } from "@/modules/voting/lib";
import { VotesTable } from "@/modules/voting/components/votes-table";
import { getVoteStats, listVotes, VOTES_PAGE_SIZE } from "@/modules/voting/server/queries";

export const metadata: Metadata = { title: "Votes" };

const filtersSchema = z.object({
  campaign: z.uuid().optional().catch(undefined),
  filter: z.enum(["all", "flagged", "invalidated"]).catch("all"),
  page: z.coerce.number().int().min(1).max(10000).catch(1),
});

const href = (f: { campaign?: string; filter: string; page?: number }) => {
  const p = new URLSearchParams({ filter: f.filter });
  if (f.campaign) p.set("campaign", f.campaign);
  if (f.page && f.page > 1) p.set("page", String(f.page));
  return `/admin/votes?${p}`;
};

async function Votes({ searchParams }: { searchParams: PageProps<"/admin/votes">["searchParams"] }) {
  await requireStaff();
  const parsed = filtersSchema.parse(await searchParams);
  const campaigns = await listFilterCampaigns();
  const campaignId = parsed.campaign ?? campaigns[0]?.id;
  if (!campaignId) {
    return (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Vote />
          </EmptyMedia>
          <EmptyTitle>No campaigns yet</EmptyTitle>
          <EmptyDescription>Votes appear here once a campaign you manage opens voting.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  const [stats, { rows, total }, perms] = await Promise.all([
    getVoteStats(campaignId),
    listVotes({ campaignId, filter: parsed.filter, page: parsed.page }),
    getCampaignPermissions(campaignId),
  ]);
  const pages = Math.max(1, Math.ceil(total / VOTES_PAGE_SIZE));
  const reasons = Object.entries(stats?.rejections_by_reason ?? {}).sort((a, b) => b[1] - a[1]);

  return (
    <div className="space-y-8">
      {campaigns.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {campaigns.map((c) => (
            <Button key={c.id} asChild size="sm" variant={c.id === campaignId ? "secondary" : "ghost"}>
              <Link href={href({ campaign: c.id, filter: parsed.filter })}>{c.title}</Link>
            </Button>
          ))}
        </div>
      )}

      {stats && (
        <section aria-label="Vote statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Valid votes" value={stats.valid} icon={ThumbsUp} tone="olive" />
          <StatCard label="Unique voters" value={stats.unique_devices} icon={Fingerprint} hint="Devices and signed-in accounts" />
          <StatCard label="Flagged for review" value={stats.flagged} icon={ShieldAlert} tone="yellow" />
          <StatCard label="Invalidated" value={stats.invalidated} icon={Ban} tone="red" />
        </section>
      )}

      {reasons.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Blocked attempts (last 7 days)</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
              {reasons.map(([code, n]) => (
                <li key={code} className="flex items-center justify-between gap-3 rounded-lg bg-muted/60 px-3 py-2">
                  <span className="text-muted-foreground">{VOTE_MESSAGES[code] ?? code}</span>
                  <span className="font-semibold tabular">{n}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <div className="space-y-4">
        <nav aria-label="Filter" className="flex w-fit flex-wrap gap-1 rounded-lg bg-muted p-1">
          {(
            [
              ["all", "All votes"],
              ["flagged", "Flagged"],
              ["invalidated", "Invalidated"],
            ] as const
          ).map(([value, label]) => (
            <Link
              key={value}
              href={href({ campaign: campaignId, filter: value })}
              aria-current={parsed.filter === value ? "page" : undefined}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-medium",
                parsed.filter === value ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </Link>
          ))}
        </nav>
        {rows.length === 0 ? (
          <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
            {parsed.filter === "flagged" ? "Nothing suspicious detected. Checks run every 5 minutes." : "No votes here yet."}
          </p>
        ) : (
          <>
            <VotesTable rows={rows} canManage={perms.isAdmin} />
            {pages > 1 && (
              <div className="flex items-center justify-center gap-2 text-sm">
                {parsed.page > 1 && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={href({ campaign: campaignId, filter: parsed.filter, page: parsed.page - 1 })}>Previous</Link>
                  </Button>
                )}
                <span className="tabular text-muted-foreground">
                  Page {parsed.page} of {pages}
                </span>
                {parsed.page < pages && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={href({ campaign: campaignId, filter: parsed.filter, page: parsed.page + 1 })}>Next</Link>
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function VotesPage({ searchParams }: PageProps<"/admin/votes">) {
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Manage"
        title="Votes"
        description="Vote activity, automatic suspicious-pattern flags and blocked attempts. Invalidated votes stop counting immediately."
      />
      <Suspense fallback={<PageSkeleton blocks={4} />}>
        <Votes searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
