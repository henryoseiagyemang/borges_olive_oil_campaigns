import Link from "next/link";
import type { Metadata } from "next";
import { Bell, ShieldAlert, Sparkles } from "lucide-react";
import { StatusBadge } from "@/components/shared/status-badge";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/authz/session";
import { CurrentThemeCard } from "@/modules/campaigns/components/public-campaign";
import { currentWeek } from "@/modules/campaigns/lib";
import { countMyUnread } from "@/modules/notifications/server/queries";
import { getMyParticipant, getMyParticipations } from "@/modules/participants/server/queries";

export const metadata: Metadata = { title: "My portal" };

export default async function PortalHome() {
  const user = await requireUser("/portal");
  const [unread, participant] = await Promise.all([countMyUnread(), getMyParticipant()]);
  const participations = participant ? await getMyParticipations(participant.id) : [];
  const live = participations.flatMap((p) => {
    if (p.status !== "active") return [];
    const week = currentWeek(p.campaign.campaign_weeks);
    return week ? [{ campaign: p.campaign, week }] : [];
  });
  const firstName = user.profile.full_name.split(" ")[0];
  const suspended = user.profile.account_status === "suspended";

  return (
    <div className="space-y-8">
      <PageHeader
        meta={participant ? <StatusBadge tone="brand"><span className="font-mono">{participant.participant_number}</span></StatusBadge> : undefined}
        title={`Hello, ${firstName}`}
        description="Your campaigns, entries and notifications in one place."
      />

      {suspended && (
        <div role="alert" className="flex gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
          <ShieldAlert className="size-5 shrink-0 text-destructive" />
          <div>
            <p className="font-semibold text-destructive">Your account is suspended</p>
            <p className="text-muted-foreground">
              You can&apos;t submit entries or join campaigns. Reason: {user.profile.suspended_reason}
            </p>
          </div>
        </div>
      )}

      {live.length > 0 && (
        <section aria-labelledby="this-week" className="space-y-4">
          <h2 id="this-week" className="text-xl font-semibold">This week</h2>
          {live.map(({ campaign, week }) => (
            <div key={campaign.id} className="space-y-2">
              {live.length > 1 && <p className="text-sm font-medium text-muted-foreground">{campaign.title}</p>}
              <CurrentThemeCard week={week} campaign={campaign} compact />
            </div>
          ))}
        </section>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {!participant ? (
          <Card className="bg-brand-yellow text-brand-ink ring-0">
            <CardHeader>
              <Sparkles className="size-5" />
              <CardTitle className="font-display text-xl">Take part in a campaign</CardTitle>
              <CardDescription className="text-brand-ink/75">
                Get your participant number, then join an open campaign and submit entries each week.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild>
                <Link href="/portal/become-participant">Become a participant</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <Sparkles className="size-5 text-primary" />
              <CardTitle>Your campaigns</CardTitle>
              <CardDescription>
                {participations.filter((p) => p.status === "active").length} active ·{" "}
                {live.length > 0 ? `${live.length} with a live theme` : "no theme is live right now"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild variant="outline" size="sm">
                <Link href="/portal/campaigns">Manage campaigns</Link>
              </Button>
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader>
            <Bell className="size-5 text-primary" />
            <CardTitle>Notifications</CardTitle>
            <CardDescription>{unread > 0 ? `${unread} unread` : "You're all caught up."}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline" size="sm">
              <Link href="/portal/notifications">Open</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
