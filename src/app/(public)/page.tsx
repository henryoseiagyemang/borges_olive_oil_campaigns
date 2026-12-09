import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { CampaignCard, CurrentThemeCard, FeaturedCampaign, pickFeatured } from "@/modules/campaigns/components/public-campaign";
import { currentWeek } from "@/modules/campaigns/lib";
import { getPublicCampaigns } from "@/modules/campaigns/server/public";
import { LatestEntries } from "@/modules/gallery/components/latest-entries";
import { TopThree } from "@/modules/leaderboard/components/top-three";

/** The sequence is the information here, so the steps keep their numbers. */
const steps = [
  { title: "Create", body: "Each week brings a new theme. Capture it in a photo or a short video and submit it from your portal." },
  { title: "Vote", body: "Browse approved entries and vote for the ones you love. No account needed, just tap vote." },
  { title: "Rise", body: "Weekly and overall leaderboards update as votes come in, all the way to the final podium." },
];

async function HeroFeature() {
  const campaigns = await getPublicCampaigns();
  return <FeaturedCampaign campaigns={campaigns} className="enter [--i:3]" />;
}

/** Live campaigns' current themes, then other open/upcoming campaigns. Cached (public data). */
async function CampaignsShowcase() {
  const campaigns = await getPublicCampaigns();
  const running = campaigns.filter((c) => c.status === "active");
  const themes = running.flatMap((c) => {
    const week = currentWeek(c.campaign_weeks);
    return week ? [{ campaign: c, week }] : [];
  });
  // The hero already features one campaign; don't repeat it below.
  const featuredId = pickFeatured(campaigns)?.id;
  const others = campaigns.filter(
    (c) =>
      ["published", "upcoming", "active", "paused"].includes(c.status) &&
      c.id !== featuredId &&
      !themes.some((t) => t.campaign.id === c.id),
  );

  if (themes.length === 0 && others.length === 0) {
    // The hero's featured campaign is the whole story: nothing more to list.
    if (featuredId) return null;
    return (
      <Empty className="border border-dashed bg-card">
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
    <div className="space-y-20 border-t pt-20 sm:space-y-24 sm:pt-24">
      {themes.length > 0 && (
        <section aria-labelledby="this-week" className="space-y-6">
          <h2 id="this-week" className="text-3xl font-semibold sm:text-4xl">
            This week&apos;s theme{themes.length > 1 ? "s" : ""}
          </h2>
          <div className="space-y-6">
            {themes.map(({ campaign, week }) => (
              <div key={campaign.id} className="space-y-2">
                {themes.length > 1 && <p className="text-sm font-medium text-muted-foreground">{campaign.title}</p>}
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
        <section aria-labelledby="more-campaigns" className="space-y-6">
          <div className="flex items-end justify-between gap-4">
            <h2 id="more-campaigns" className="text-3xl font-semibold sm:text-4xl">
              Campaigns
            </h2>
            <Link href="/campaigns" className="group inline-flex items-center gap-1 text-sm font-medium text-primary">
              See all
              <ArrowRight className="size-4 transition-transform duration-200 ease-(--ease-out-strong) group-hover:translate-x-0.5" aria-hidden />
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
      {/* Hero: the Borges yellow field, closed by the arched red banner from the logo. */}
      <section className="relative overflow-hidden bg-brand-yellow text-brand-ink">
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 pt-14 pb-20 sm:px-6 md:pt-20 md:pb-28 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
          <div className="space-y-7">
            <h1 className="enter text-[clamp(2.6rem,5.4vw,4.9rem)] leading-[0.98] font-semibold">
              Share the moments the Mediterranean way.
            </h1>
            <p className="enter max-w-xl text-lg text-brand-ink/80 [--i:1] sm:text-xl">
              Week by week, theme by theme: create, share and vote in Borges creative campaigns.
            </p>
            <div className="enter flex flex-wrap items-center gap-3 [--i:2]">
              <Button
                asChild
                size="lg"
                className="h-12 rounded-xl bg-[#c8102e] px-6 text-base text-white shadow-[0_10px_24px_-12px_rgb(158_12_36/0.9)] hover:bg-brand-red-deep dark:bg-[#c8102e] dark:text-white dark:hover:bg-brand-red-deep"
              >
                <Link href="/register">
                  Join a campaign <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="ghost"
                className="h-12 rounded-xl px-5 text-base text-brand-ink hover:bg-brand-ink/8 hover:text-brand-ink dark:text-brand-ink dark:hover:bg-brand-ink/8"
              >
                <Link href="/campaigns">Browse campaigns</Link>
              </Button>
            </div>
          </div>
          <Suspense fallback={<div className="aspect-[4/3] rounded-3xl bg-brand-cream/50" />}>
            <HeroFeature />
          </Suspense>
        </div>
        <div aria-hidden className="relative h-10 sm:h-14">
          <div className="banner-arch absolute inset-x-[-10%] bottom-0 h-full bg-brand-red" />
          <div className="banner-arch absolute inset-x-[-10%] bottom-0 h-[78%] border-t-[3px] border-white/90" />
        </div>
      </section>

      <section aria-labelledby="how-it-works" className="mx-auto max-w-7xl px-4 pt-20 pb-20 sm:px-6 sm:pt-24 sm:pb-24">
        <h2 id="how-it-works" className="sr-only">
          How it works
        </h2>
        <ol className="grid gap-10 md:grid-cols-3 md:gap-0 md:divide-x">
          {steps.map(({ title, body }, i) => (
            <li key={title} className="space-y-3 md:px-8 md:first:pl-0 md:last:pr-0">
              <div className="flex items-baseline gap-3">
                <span aria-hidden className="font-display text-5xl leading-none font-semibold text-primary tabular">
                  {i + 1}
                </span>
                <h3 className="text-2xl font-semibold">{title}</h3>
              </div>
              <p className="max-w-[40ch] text-muted-foreground">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 sm:pb-24">
        <CampaignsShowcase />
      </section>
    </>
  );
}
