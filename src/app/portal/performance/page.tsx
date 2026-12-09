import Link from "next/link";
import type { Metadata } from "next";
import { Trophy } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { requireUser } from "@/lib/authz/session";
import { formatNumber } from "@/lib/format";
import { getOverallLeaderboard } from "@/modules/leaderboard/server/queries";
import { Movement } from "@/modules/leaderboard/components/movement";
import { getMyParticipant, getMyParticipations } from "@/modules/participants/server/queries";

export const metadata: Metadata = { title: "My performance" };

export default async function PerformancePage() {
  await requireUser("/portal/performance");
  const participant = await getMyParticipant();
  const participations = participant ? (await getMyParticipations(participant.id)).filter((p) => p.status === "active") : [];
  const boards = await Promise.all(
    participations.map(async (p) => {
      const rows = await getOverallLeaderboard(p.campaign.id);
      return { participation: p, rows, me: rows.find((r) => r.participant_number === participant?.participant_number) };
    }),
  );

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Performance" title="My performance" description="Your position in each campaign, week by week." />
      {boards.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Trophy />
            </EmptyMedia>
            <EmptyTitle>No rankings yet</EmptyTitle>
            <EmptyDescription>Join a campaign and get an entry approved to appear on the leaderboard.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        boards.map(({ participation, rows, me }) => (
          <Card key={participation.id}>
            <CardHeader>
              <CardTitle>{participation.campaign.title}</CardTitle>
              <CardDescription>
                {me
                  ? `Overall position ${me.rank_position} of ${rows.length}${me.votes !== null ? ` · ${formatNumber(me.votes)} votes` : ""}`
                  : "You'll appear here once one of your entries is approved and voting opens."}
              </CardDescription>
            </CardHeader>
            {me && (
              <CardContent className="space-y-4">
                <div className="flex items-center gap-3">
                  <span className="font-display text-5xl font-semibold tabular">#{me.rank_position}</span>
                  <Movement current={me.rank_position} previous={me.previous_rank} />
                </div>
                <ul className="flex flex-wrap gap-2">
                  {me.weekly.map((w) => (
                    <li key={w.week_number} className="rounded-lg bg-muted px-3 py-2 text-sm">
                      Week {w.week_number}
                      {w.votes !== undefined && <span className="ml-2 font-semibold tabular">{formatNumber(w.votes)}</span>}
                    </li>
                  ))}
                </ul>
                <Button asChild variant="outline" size="sm">
                  <Link href={`/campaigns/${participation.campaign.slug}/leaderboard`}>Full leaderboard</Link>
                </Button>
              </CardContent>
            )}
          </Card>
        ))
      )}
    </div>
  );
}
