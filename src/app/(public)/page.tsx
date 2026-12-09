import Link from "next/link";
import { ArrowRight, Camera, Trophy, Vote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { OliveDivider } from "@/components/brand/logo";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { CampaignCard, CurrentThemeCard } from "@/modules/campaigns/components/public-campaign";
import { currentWeek } from "@/modules/campaigns/lib";
import { getPublicCampaigns } from "@/modules/campaigns/server/public";
import { LatestEntries } from "@/modules/gallery/components/latest-entries";
import { TopThree } from "@/modules/leaderboard/components/top-three";
import { Suspense } from "react";

const steps = [
  {
    icon: Camera,
    title: "Create",
    body: "Each week brings a new theme. Capture it in a photo or a short video and submit it from your portal.",
  },
  {
    icon: Vote,
    title: "Vote",
    body: "Browse approved entries and vote for the ones you love. No account needed, just tap vote.",
  },
  {
    icon: Trophy,
    title: "Rise",
    body: "Weekly and overall leaderboards update as votes come in, all the way to the final podium.",
  },
];

/** Live campaigns' current themes, then other open/upcoming campaigns. Cached (public data). */
async function CampaignsShowcase() {
  const campaigns = await getPublicCampaigns();
  const running = campaigns.filter((c) => c.status === "active");
  const themes = running.flatMap((c) => {
    const week = currentWeek(c.campaign_weeks);
    return week ? [{ campaign: c, week }] : [];
  });
  const others = campaigns.filter(
    (c) =>
      ["published", "upcoming", "active", "paused"].includes(c.status) && !themes.some((t) => t.campaign.id === c.id),
  );

  if (themes.length === 0 && others.length === 0) {
    return (
      <Empty className="border-border bg-card border border-dashed">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Trophy />
          </EmptyMedia>
          <EmptyTitle>No campaigns are live yet</EmptyTitle>
          <EmptyDescription>
            Want to take part? Create an account and we&apos;ll notify you the moment the first campaign opens for
            registration.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="space-y-12">
      {themes.length > 0 && (
        <section aria-labelledby="this-week" className="space-y-5">
          <h2 id="this-week" className="text-3xl font-semibold">
            This week&apos;s theme{themes.length > 1 ? "s" : ""}
          </h2>
          <div className="space-y-6">
            {themes.map(({ campaign, week }) => (
              <div key={campaign.id} className="space-y-2">
                {themes.length > 1 && <p className="text-muted-foreground text-sm font-medium">{campaign.title}</p>}
                <CurrentThemeCard week={week} campaign={campaign} compact />
              </div>
            ))}
          </div>
        </section>
      )}
      {running.slice(0, 1).map((c) => (
        <Suspense key={`top-${c.id}`} fallback={null}>
          <TopThree campaignId={c.id} slug={c.slug} title={c.title} />
        </Suspense>
      ))}
      {running.map((c) => (
        <LatestEntries
          key={c.id}
          campaignId={c.id}
          slug={c.slug}
          title={running.length > 1 ? `Latest from ${c.title}` : "Latest entries"}
        />
      ))}
      {others.length > 0 && (
        <section aria-labelledby="more-campaigns" className="space-y-5">
          <div className="flex items-end justify-between gap-4">
            <h2 id="more-campaigns" className="text-3xl font-semibold">
              Campaigns
            </h2>
            <Link href="/campaigns" className="text-primary text-sm font-medium hover:underline">
              See all →
            </Link>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {others.slice(0, 3).map((c) => (
              <CampaignCard key={c.id} campaign={c} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default function HomePage() {
  return (
    <>
      {/* Hero: Borges yellow field with the arched banner motif from the logo */}
      <section className="bg-brand-yellow text-brand-ink relative overflow-hidden">
        <div aria-hidden className="banner-arch bg-brand-red absolute inset-x-[-10%] bottom-0 h-20 sm:h-28" />
        <div
          aria-hidden
          className="banner-arch absolute inset-x-[-10%] bottom-0 h-[4.4rem] border-t-[3px] border-white/90 sm:h-[6.4rem]"
        />
        <div className="relative mx-auto grid max-w-7xl gap-10 px-4 pt-14 pb-32 sm:px-6 md:pt-24 md:pb-44">
          <div className="max-w-3xl space-y-6">
            <p className="bg-brand-ink/90 text-brand-yellow inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold tracking-[0.16em] uppercase">
              Borges Campaigns
            </p>
            <h1 className="text-5xl leading-[1.02] font-semibold text-balance sm:text-6xl md:text-7xl">
              Share the moments the Mediterranean way.
            </h1>
            <p className="text-brand-ink/80 max-w-xl text-lg text-pretty">
              Week by week, theme by theme: create, share and vote in Borges creative campaigns.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg" className="h-11 px-5 text-base">
                <Link href="/register">
                  Join a campaign <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="border-brand-ink/20 text-brand-ink dark:border-brand-ink/20 dark:text-brand-ink h-11 bg-white/60 px-5 text-base hover:bg-white dark:bg-white/60 dark:hover:bg-white"
              >
                <Link href="/login">Sign in</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="grid gap-8 md:grid-cols-3">
          {steps.map(({ icon: Icon, title, body }, i) => (
            <div key={title} className="space-y-3">
              <div className="flex items-center gap-3">
                <span className="bg-primary/10 text-primary flex size-11 items-center justify-center rounded-xl">
                  <Icon className="size-5" />
                </span>
                <span className="font-display text-muted-foreground tabular text-sm">0{i + 1}</span>
              </div>
              <h2 className="text-2xl font-semibold">{title}</h2>
              <p className="text-muted-foreground text-pretty">{body}</p>
            </div>
          ))}
        </div>

        <OliveDivider className="my-16" />

        <CampaignsShowcase />
      </section>
    </>
  );
}
