import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { z } from "zod";
import { ArrowRight, Flag, Heart, Images, Inbox, ShieldCheck, Users, UserX } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { StatCard } from "@/components/shared/stat-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireStaff } from "@/lib/authz/session";
import { cn } from "@/lib/utils";
import { BarsChart, TrendChart } from "@/modules/analytics/components/charts";
import { getDashboard } from "@/modules/analytics/server/queries";
import { getOverallLeaderboard } from "@/modules/leaderboard/server/queries";
import { listFilterCampaigns } from "@/modules/participants/server/queries";
import { formatBytes } from "@/modules/submissions/lib";
import { getUserStats } from "@/modules/users/server/queries";

export const metadata: Metadata = { title: "Admin overview" };

async function Overview({ searchParams }: { searchParams: PageProps<"/admin">["searchParams"] }) {
  const user = await requireStaff();
  const { campaign: raw } = await searchParams;
  const campaigns = await listFilterCampaigns();
  const campaignId = z.uuid().safeParse(raw).success && campaigns.some((c) => c.id === raw) ? (raw as string) : null;

  const [dashboard, leaders, users] = await Promise.all([
    getDashboard(campaignId),
    campaignId ? getOverallLeaderboard(campaignId) : Promise.resolve([]),
    user.isSuperAdmin && !campaignId ? getUserStats() : Promise.resolve(null),
  ]);
  const { stats, series, weeks, engagement } = dashboard;
  const scopeTab = (active: boolean) =>
    cn("rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap", active ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground");

  return (
    <div className="space-y-8">
      {campaigns.length > 0 && (
        <nav aria-label="Scope" className="flex max-w-full gap-1 overflow-x-auto rounded-lg bg-muted p-1 md:w-fit">
          <Link href="/admin" className={scopeTab(!campaignId)} aria-current={!campaignId ? "page" : undefined}>
            {user.isSuperAdmin ? "All campaigns" : "My campaigns"}
          </Link>
          {campaigns.map((c) => (
            <Link key={c.id} href={`/admin?campaign=${c.id}`} className={scopeTab(campaignId === c.id)} aria-current={campaignId === c.id ? "page" : undefined}>
              {c.title}
            </Link>
          ))}
        </nav>
      )}

      <section aria-label="Key figures" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {!campaignId && <StatCard label="Campaigns" value={stats.campaigns} icon={Flag} hint={`${stats.active_campaigns} active now`} />}
        <StatCard label="Participants" value={stats.participants} icon={Users} tone="olive" />
        <StatCard label="Entries submitted" value={stats.submissions} icon={Images} hint={`${stats.approved} approved`} />
        <StatCard label="Awaiting review" value={stats.pending} icon={Inbox} tone="yellow" />
        <StatCard label="Valid votes" value={stats.votes} icon={Heart} tone="red" hint={`${stats.voters} unique voters`} />
        {campaignId && (
          <StatCard label="Media stored" value={stats.media_files} icon={Images} hint={formatBytes(Number(stats.media_bytes))} />
        )}
      </section>

      {stats.pending > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3">
          <p className="text-sm">
            <ShieldCheck className="mr-1.5 inline size-4 text-amber-700 dark:text-amber-300" />
            {stats.pending} entr{stats.pending === 1 ? "y is" : "ies are"} waiting for review.
          </p>
          <Button asChild size="sm" variant="outline">
            <Link href={`/admin/moderation${campaignId ? `?campaign=${campaignId}` : ""}`}>
              Review now <ArrowRight />
            </Link>
          </Button>
        </div>
      )}

      <section aria-label="Activity" className="grid gap-4 lg:grid-cols-2">
        <TrendChart title="Votes" description="Valid votes per day, last 30 days" data={series} dataKey="votes" unit="vote" color="var(--chart-1)" />
        <TrendChart title="Entries submitted" description="Entries sent for review per day, last 30 days" data={series} dataKey="submissions" unit="entry" color="var(--chart-2)" />
      </section>

      {campaignId && (
        <section aria-label="Campaign breakdown" className="grid gap-4 lg:grid-cols-2">
          <BarsChart
            title="Votes by week"
            rows={weeks.map((w) => ({ name: w.week, value: w.votes }))}
            unit="vote"
            color="var(--chart-1)"
            categoryLabel="Week"
          />
          <BarsChart
            title="Approved entries by week"
            rows={weeks.map((w) => ({ name: w.week, value: w.approved }))}
            unit="entry"
            color="var(--chart-2)"
            categoryLabel="Week"
          />
          <BarsChart
            title="Top participants"
            description="Overall valid votes"
            rows={leaders.slice(0, 10).map((l) => ({ name: l.full_name, value: l.votes ?? 0 }))}
            unit="vote"
            color="var(--chart-1)"
            layout="horizontal-bars"
            categoryLabel="Participant"
          />
          {engagement && (
            <Card>
              <CardHeader>
                <CardTitle>Engagement</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="grid grid-cols-2 gap-4">
                  {[
                    { label: "Participants with an entry", value: `${engagement.with_entry} of ${engagement.participants}` },
                    { label: "Entries per participant", value: String(engagement.avg_entries) },
                    {
                      label: "Submission rate",
                      value: engagement.submission_rate === null ? "—" : `${engagement.submission_rate}%`,
                      hint: `across ${engagement.finished_weeks} finished week${engagement.finished_weeks === 1 ? "" : "s"}`,
                    },
                    { label: "Approval rate", value: engagement.approval_rate === null ? "—" : `${engagement.approval_rate}%`, hint: "of reviewed entries" },
                  ].map((m) => (
                    <div key={m.label} className="rounded-lg bg-muted/60 p-3">
                      <dt className="text-xs text-muted-foreground">{m.label}</dt>
                      <dd className="font-display text-2xl font-semibold tabular">{m.value}</dd>
                      {m.hint && <dd className="text-xs text-muted-foreground">{m.hint}</dd>}
                    </div>
                  ))}
                </dl>
              </CardContent>
            </Card>
          )}
        </section>
      )}

      {users && (
        <section aria-label="Accounts" className="grid gap-4 sm:grid-cols-3">
          <StatCard label="Registered accounts" value={users.total} icon={Users} />
          <StatCard label="Super admins" value={users.superAdmins} icon={ShieldCheck} tone="yellow" />
          <StatCard label="Suspended" value={users.suspended} icon={UserX} />
        </section>
      )}
    </div>
  );
}

export default function AdminOverview({ searchParams }: PageProps<"/admin">) {
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Overview" title="Dashboard" description="How your campaigns are doing, updated live." />
      <Suspense fallback={<PageSkeleton blocks={6} grid />}>
        <Overview searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
