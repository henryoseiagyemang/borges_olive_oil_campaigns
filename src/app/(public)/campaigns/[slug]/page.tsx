import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowRight, PauseCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { OliveDivider } from "@/components/brand/logo";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { campaignAssetUrl } from "@/lib/storage";
import { formatDateTimeInZone, formatRangeInZone } from "@/lib/datetime";
import { CampaignStatusBadge } from "@/modules/campaigns/components/badges";
import { CurrentThemeCard, WeekTimeline } from "@/modules/campaigns/components/public-campaign";
import { currentWeek } from "@/modules/campaigns/lib";
import { getPublicCampaign } from "@/modules/campaigns/server/public";
import { LatestEntries } from "@/modules/gallery/components/latest-entries";

export async function generateMetadata({ params }: PageProps<"/campaigns/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const campaign = await getPublicCampaign(slug);
  if (!campaign) notFound();
  const image = campaignAssetUrl(campaign.banner_path ?? campaign.thumbnail_path);
  return {
    title: campaign.title,
    description: campaign.topic,
    openGraph: { title: campaign.title, description: campaign.topic, images: image ? [image] : undefined },
  };
}

async function CampaignDetail({ params }: { params: PageProps<"/campaigns/[slug]">["params"] }) {
  const { slug } = await params;
  const campaign = await getPublicCampaign(slug);
  if (!campaign) notFound();

  const banner = campaignAssetUrl(campaign.banner_path);
  const weeks = campaign.campaign_weeks;
  const live = currentWeek(weeks);
  const tz = campaign.timezone;
  const registrationOpen = campaign.status === "upcoming" || campaign.status === "active";

  return (
    <>
      <section className="bg-brand-yellow text-brand-ink relative overflow-hidden">
        {banner && <Image src={banner} alt="" fill priority sizes="100vw" className="object-cover opacity-90" />}
        {banner && (
          <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent" />
        )}
        <div aria-hidden className="banner-arch bg-brand-red absolute inset-x-[-10%] bottom-0 h-16 sm:h-24" />
        <div
          className={`relative mx-auto max-w-7xl space-y-5 px-4 pt-16 pb-28 sm:px-6 md:pt-24 md:pb-36 ${banner ? "text-white" : ""}`}
        >
          <CampaignStatusBadge status={campaign.status} />
          <h1 className="max-w-4xl text-5xl leading-[1.04] font-semibold text-balance sm:text-6xl">{campaign.title}</h1>
          <p className={`max-w-2xl text-lg text-pretty ${banner ? "text-white/85" : "text-brand-ink/80"}`}>
            {campaign.topic}
          </p>
          <p className={`text-sm font-medium ${banner ? "text-white/80" : "text-brand-ink/70"}`}>
            {formatRangeInZone(campaign.start_date, campaign.end_date, tz)} · {campaign.duration_weeks} weekly themes
          </p>
          <div className="flex flex-wrap gap-3">
            {registrationOpen && (
              <Button asChild size="lg" className="h-11 px-5 text-base">
                <Link href={`/portal/campaigns?join=${campaign.slug}`}>
                  Take part <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
            )}
            <Button
              asChild
              size="lg"
              variant="outline"
              className="border-brand-ink/20 text-brand-ink dark:border-brand-ink/20 dark:text-brand-ink h-11 bg-white/70 px-5 text-base hover:bg-white dark:bg-white/70 dark:hover:bg-white"
            >
              <Link href={`/campaigns/${campaign.slug}/gallery`}>View gallery</Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="border-brand-ink/20 text-brand-ink dark:border-brand-ink/20 dark:text-brand-ink h-11 bg-white/70 px-5 text-base hover:bg-white dark:bg-white/70 dark:hover:bg-white"
            >
              <Link href={`/campaigns/${campaign.slug}/leaderboard`}>Leaderboard</Link>
            </Button>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-14 px-4 py-14 sm:px-6">
        {campaign.status === "paused" && (
          <p
            role="status"
            className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm"
          >
            <PauseCircle className="size-5 shrink-0 text-amber-600" />
            This campaign is paused. Submissions and voting will resume soon.
          </p>
        )}

        {live && (
          <section aria-labelledby="this-week" className="space-y-5">
            <h2 id="this-week" className="text-2xl font-semibold">
              This week
            </h2>
            <CurrentThemeCard week={live} campaign={campaign} />
          </section>
        )}

        <LatestEntries campaignId={campaign.id} slug={campaign.slug} />

        <div className="grid gap-12 lg:grid-cols-[1fr_380px]">
          <section aria-labelledby="about" className="space-y-6">
            <h2 id="about" className="text-2xl font-semibold">
              About the campaign
            </h2>
            {campaign.description && <p className="text-lg text-pretty whitespace-pre-line">{campaign.description}</p>}
            {campaign.objective && (
              <div className="bg-muted/60 rounded-xl p-5">
                <p className="text-muted-foreground text-xs font-semibold tracking-[0.16em] uppercase">Objective</p>
                <p className="mt-1 whitespace-pre-line">{campaign.objective}</p>
              </div>
            )}
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div className="bg-card rounded-xl border p-4">
                <dt className="text-muted-foreground">Registration opens</dt>
                <dd className="font-medium">{formatDateTimeInZone(campaign.registration_opens_at, tz)}</dd>
              </div>
              <div className="bg-card rounded-xl border p-4">
                <dt className="text-muted-foreground">Registration closes</dt>
                <dd className="font-medium">{formatDateTimeInZone(campaign.registration_closes_at, tz)}</dd>
              </div>
            </dl>
            {campaign.terms && (
              <details className="group bg-card rounded-xl border p-5">
                <summary className="cursor-pointer font-medium">Terms and conditions</summary>
                <p className="text-muted-foreground mt-3 text-sm whitespace-pre-line">{campaign.terms}</p>
              </details>
            )}
          </section>

          <section aria-labelledby="weeks" className="space-y-6">
            <h2 id="weeks" className="text-2xl font-semibold">
              Weekly themes
            </h2>
            {weeks.length > 0 ? (
              <WeekTimeline weeks={weeks} timezone={tz} />
            ) : (
              <p className="text-muted-foreground text-sm">Themes will be revealed soon.</p>
            )}
            <p className="text-muted-foreground text-xs">Times shown in {tz.replaceAll("_", " ")}.</p>
          </section>
        </div>
        <OliveDivider />
      </div>
    </>
  );
}

export default function CampaignPage({ params }: PageProps<"/campaigns/[slug]">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <PageSkeleton blocks={3} />
        </div>
      }
    >
      <CampaignDetail params={params} />
    </Suspense>
  );
}
