import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { CalendarClock, Flag } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { requireUser } from "@/lib/authz/session";
import { formatDateTimeInZone } from "@/lib/datetime";
import { CampaignStatusBadge } from "@/modules/campaigns/components/badges";
import { isRegistrationOpen } from "@/modules/campaigns/lib";
import { getPublicCampaigns } from "@/modules/campaigns/server/public";
import { JoinCampaignButton } from "@/modules/participants/components/join-campaign-button";
import { PARTICIPATION_LABEL, PARTICIPATION_TONE } from "@/modules/participants/components/participants-table";
import { WithdrawButton } from "@/modules/participants/components/withdraw-button";
import { getMyParticipant, getMyParticipations } from "@/modules/participants/server/queries";

export const metadata: Metadata = { title: "My campaigns" };

async function Content({ searchParams }: { searchParams: PageProps<"/portal/campaigns">["searchParams"] }) {
  await requireUser("/portal/campaigns");
  const params = await searchParams;
  const joinSlug = typeof params.join === "string" ? params.join : undefined;
  const participant = await getMyParticipant();
  const [participations, campaigns] = await Promise.all([
    participant ? getMyParticipations(participant.id) : Promise.resolve([]),
    getPublicCampaigns(),
  ]);

  const joinedIds = new Set(participations.filter((p) => p.status !== "withdrawn").map((p) => p.campaign.id));
  const open = campaigns.filter((c) => isRegistrationOpen(c) && !joinedIds.has(c.id));

  return (
    <div className="space-y-10">
      {!participant && (
        <Card className="border-primary/30 bg-primary/5">
          <CardHeader>
            <CardTitle>First, get your participant number</CardTitle>
            <CardDescription>It takes a minute: confirm your name and add a phone number so we can contact winners.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href={`/portal/become-participant${joinSlug ? `?next=${encodeURIComponent(`/portal/campaigns?join=${joinSlug}`)}` : ""}`}>
                Become a participant
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      <section aria-labelledby="joined" className="space-y-4">
        <h2 id="joined" className="text-xl font-semibold">Your campaigns</h2>
        {participations.length === 0 ? (
          <p className="text-sm text-muted-foreground">You haven&apos;t joined a campaign yet.</p>
        ) : (
          <ul className="divide-y overflow-hidden rounded-xl border bg-card">
            {participations.map((p) => (
              <li key={p.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/campaigns/${p.campaign.slug}`} className="font-semibold hover:underline">
                      {p.campaign.title}
                    </Link>
                    <CampaignStatusBadge status={p.campaign.status} />
                    <StatusBadge tone={PARTICIPATION_TONE[p.status]}>{PARTICIPATION_LABEL[p.status]}</StatusBadge>
                  </div>
                  {p.status === "disqualified" && p.disqualified_reason && (
                    <p className="text-sm text-destructive">Reason: {p.disqualified_reason}</p>
                  )}
                </div>
                {p.status === "active" && ["upcoming", "active", "paused"].includes(p.campaign.status) && (
                  <WithdrawButton campaignId={p.campaign.id} title={p.campaign.title} />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="open" className="space-y-4">
        <h2 id="open" className="text-xl font-semibold">Open for registration</h2>
        {open.length === 0 ? (
          <Empty className="border border-dashed">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Flag />
              </EmptyMedia>
              <EmptyTitle>Nothing to join right now</EmptyTitle>
              <EmptyDescription>We&apos;ll notify you when the next campaign opens for registration.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {open.map((c) => (
              <Card key={c.id}>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <CardTitle>{c.title}</CardTitle>
                    <CampaignStatusBadge status={c.status} />
                  </div>
                  <CardDescription>{c.topic}</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap items-center justify-between gap-3">
                  <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <CalendarClock className="size-4" />
                    Join by {formatDateTimeInZone(c.registration_closes_at, c.timezone)}
                  </span>
                  {participant ? (
                    <JoinCampaignButton
                      campaignId={c.id}
                      title={c.title}
                      terms={c.terms}
                      defaultOpen={joinSlug === c.slug}
                    />
                  ) : (
                    <Button variant="outline" asChild>
                      <Link href={`/campaigns/${c.slug}`}>View campaign</Link>
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default function PortalCampaignsPage({ searchParams }: PageProps<"/portal/campaigns">) {
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="My portal" title="Campaigns" description="Join open campaigns and manage the ones you're in." />
      <Suspense fallback={<PageSkeleton blocks={3} />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
