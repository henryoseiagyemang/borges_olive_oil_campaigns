import Image from "next/image";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { PauseCircle } from "lucide-react";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { campaignAssetUrl } from "@/lib/storage";
import { formatRangeInZone } from "@/lib/datetime";
import { CampaignNav } from "@/modules/campaigns/components/campaign-nav";
import { CurrentThemeCard, MediaStatusChip, RegistrationPanel, WeekTimeline } from "@/modules/campaigns/components/public-campaign";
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
      <section className="relative isolate overflow-hidden bg-brand-yellow text-brand-ink">
        {banner && (
          <>
            <Image src={banner} alt="" fill priority sizes="100vw" className="-z-10 object-cover" />
            {/* A scrim strong enough for white text on any photo (checked by axe). */}
            <div
              aria-hidden
              className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgb(22_19_13/0.88),rgb(22_19_13/0.55)_45%,rgb(22_19_13/0.15))]"
            />
          </>
        )}
        <div
          className={`mx-auto grid max-w-7xl items-end gap-10 px-4 pt-16 pb-16 sm:px-6 md:pt-24 md:pb-24 lg:grid-cols-[1.4fr_1fr] ${banner ? "text-white" : ""}`}
        >
          <div className="max-w-4xl space-y-6">
            <MediaStatusChip status={campaign.status} className="enter" />
            <h1 className="enter text-[clamp(2.5rem,6vw,4.75rem)] leading-[1] font-semibold [--i:1]">{campaign.title}</h1>
            <p className={`enter max-w-2xl text-lg sm:text-xl [--i:2] ${banner ? "text-white/90" : "text-brand-ink/80"}`}>
              {campaign.topic}
            </p>
            <p className={`enter text-sm font-medium tabular [--i:3] ${banner ? "text-white/85" : "text-brand-ink/75"}`}>
              {formatRangeInZone(campaign.start_date, campaign.end_date, tz)} · {campaign.duration_weeks} weekly themes
            </p>
          </div>
          <RegistrationPanel campaign={campaign} canJoin={registrationOpen} className="enter [--i:4]" />
        </div>
        <div aria-hidden className="relative h-10 sm:h-14">
          <div className="banner-arch absolute inset-x-[-10%] bottom-0 h-full bg-brand-red" />
          <div className="banner-arch absolute inset-x-[-10%] bottom-0 h-[78%] border-t-[3px] border-white/90" />
        </div>
      </section>

      <CampaignNav slug={campaign.slug} title={campaign.title} canJoin={registrationOpen} />

      <div className="mx-auto max-w-7xl space-y-20 px-4 py-14 sm:px-6 sm:py-20">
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
            <h2 id="this-week" className="text-3xl font-semibold">
              This week
            </h2>
            <CurrentThemeCard week={live} campaign={campaign} />
          </section>
        )}

        <LatestEntries campaignId={campaign.id} slug={campaign.slug} />

        <div className="grid gap-12 lg:grid-cols-[1fr_380px]">
          <section aria-labelledby="about" className="space-y-6">
            <h2 id="about" className="text-3xl font-semibold">
              About the campaign
            </h2>
            {campaign.description && <p className="max-w-[65ch] text-lg whitespace-pre-line">{campaign.description}</p>}
            {campaign.objective && (
              <div className="rounded-2xl bg-brand-yellow-soft p-6 text-brand-ink dark:bg-accent dark:text-accent-foreground">
                <h3 className="text-xl font-semibold">What we&apos;re looking for</h3>
                <p className="mt-2 max-w-[65ch] whitespace-pre-line">{campaign.objective}</p>
              </div>
            )}
            {campaign.terms && (
              <details className="group bg-card rounded-xl border p-5">
                <summary className="cursor-pointer font-medium">Terms and conditions</summary>
                <p className="text-muted-foreground mt-3 text-sm whitespace-pre-line">{campaign.terms}</p>
              </details>
            )}
          </section>

          <section aria-labelledby="weeks" className="space-y-6">
            <h2 id="weeks" className="text-3xl font-semibold">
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
