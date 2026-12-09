import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, CalendarDays, Camera, Check, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { campaignAssetUrl } from "@/lib/storage";
import { formatDateTimeInZone, formatRangeInZone } from "@/lib/datetime";
import { WeekStatusBadge } from "./badges";
import { Countdown } from "./countdown";
import { CAMPAIGN_STATUS, currentWeek } from "../lib";
import type { PublicCampaign, PublicWeek } from "../server/public";

/**
 * Status on top of media (a photo or the yellow field): a solid ink chip, so it
 * reads on any picture in either theme. The dot carries the status colour.
 */
export function MediaStatusChip({ status, className }: { status: PublicCampaign["status"]; className?: string }) {
  const meta = CAMPAIGN_STATUS[status];
  const dot =
    meta.tone === "success" ? "bg-brand-olive-soft" : meta.tone === "warning" ? "bg-amber-300" : meta.tone === "danger" ? "bg-red-300" : "bg-brand-yellow";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full bg-brand-ink/85 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur-sm",
        className,
      )}
    >
      <span aria-hidden className={cn("size-1.5 rounded-full", dot, status === "active" && "animate-pulse")} />
      {meta.label}
    </span>
  );
}

/**
 * The arch-and-field brand surface used when a campaign has no artwork yet.
 * `ink` inverts it for use on the yellow hero, where a yellow field would vanish.
 */
function BrandField({ label, ink = false }: { label?: string; ink?: boolean }) {
  return (
    <div aria-hidden className={cn("absolute inset-0", ink ? "bg-brand-ink" : "bg-brand-yellow")}>
      <div className="banner-arch absolute inset-x-[-12%] bottom-0 h-[38%] bg-brand-red" />
      <div
        className={cn(
          "banner-arch absolute inset-x-[-12%] bottom-0 h-[33%] border-t-2",
          ink ? "border-brand-yellow/90" : "border-white/90",
        )}
      />
      {label && (
        <span
          className={cn(
            "absolute top-1/2 left-6 -translate-y-[70%] font-display text-6xl leading-none font-semibold tabular",
            ink ? "text-brand-yellow" : "text-brand-ink/90",
          )}
        >
          {label}
        </span>
      )}
    </div>
  );
}

function scheduleLine(campaign: PublicCampaign) {
  const live = currentWeek(campaign.campaign_weeks);
  if (live) return `Week ${live.week_number} of ${campaign.duration_weeks}`;
  return formatRangeInZone(campaign.start_date, campaign.end_date, campaign.timezone);
}

/** Card for campaign lists: artwork leads, the status sits on it, one clear way in. */
export function CampaignCard({ campaign }: { campaign: PublicCampaign }) {
  const image = campaignAssetUrl(campaign.thumbnail_path ?? campaign.banner_path);
  return (
    <Link
      href={`/campaigns/${campaign.slug}`}
      className="group lift flex flex-col overflow-hidden rounded-2xl border bg-card focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <div className="relative aspect-[16/10] overflow-hidden">
        {image ? (
          <Image
            src={image}
            alt=""
            fill
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            className="lift-media object-cover"
          />
        ) : (
          <div className="lift-media absolute inset-0">
            <BrandField />
          </div>
        )}
        <MediaStatusChip status={campaign.status} className="absolute top-3 left-3" />
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-5">
        <h3 className="text-xl leading-snug font-semibold">{campaign.title}</h3>
        <p className="line-clamp-2 text-sm text-muted-foreground">{campaign.topic}</p>
        <div className="mt-auto flex items-center justify-between gap-3 pt-4 text-sm">
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <CalendarDays className="size-4" aria-hidden />
            {scheduleLine(campaign)}
          </span>
          <span className="inline-flex items-center gap-1 font-medium text-primary">
            Open
            <ArrowRight className="size-4 transition-transform duration-200 ease-(--ease-out-strong) group-hover:translate-x-0.5" aria-hidden />
          </span>
        </div>
      </div>
    </Link>
  );
}

/**
 * Hero companion on the home page: the campaign people can act on now (live,
 * else the next to open) with its live theme or its start countdown. Real data
 * only; nothing renders when there is no public campaign.
 */
export function pickFeatured(campaigns: PublicCampaign[]) {
  return (
    campaigns.find((c) => c.status === "active") ??
    [...campaigns]
      .filter((c) => c.status === "upcoming" || c.status === "published")
      .sort((a, b) => a.start_date.localeCompare(b.start_date))[0] ??
    campaigns.find((c) => c.status === "paused")
  );
}

export function FeaturedCampaign({ campaigns, className }: { campaigns: PublicCampaign[]; className?: string }) {
  const featured = pickFeatured(campaigns);
  if (!featured) return null;

  const week = currentWeek(featured.campaign_weeks);
  const image = campaignAssetUrl(week?.theme_image_path ?? featured.banner_path ?? featured.thumbnail_path);
  const countdown = week
    ? week.status === "open"
      ? { to: week.submission_deadline, label: "Entries close in" }
      : week.status === "voting"
        ? { to: week.voting_closes_at, label: "Voting closes in" }
        : { to: week.voting_opens_at, label: "Voting opens in" }
    : featured.status === "published"
      ? { to: featured.registration_opens_at, label: "Registration opens in" }
      : { to: featured.start_date, label: "Starts in" };

  return (
    <Link
      href={`/campaigns/${featured.slug}`}
      className={cn(
        "group lift block overflow-hidden rounded-3xl bg-brand-cream text-brand-ink shadow-[0_24px_60px_-28px_rgb(22_19_13/0.55)] ring-1 ring-brand-ink/10 focus-visible:ring-3 focus-visible:ring-brand-ink/40 focus-visible:outline-none",
        className,
      )}
    >
      <div className="relative aspect-[16/9] overflow-hidden">
        {image ? (
          <Image src={image} alt="" fill priority sizes="(min-width: 1024px) 40vw, 100vw" className="lift-media object-cover" />
        ) : (
          <div className="lift-media absolute inset-0">
            <BrandField
              ink
              label={
                week
                  ? String(week.week_number).padStart(2, "0")
                  : new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: featured.timezone }).format(
                      new Date(featured.start_date),
                    )
              }
            />
          </div>
        )}
        <MediaStatusChip status={featured.status} className="absolute top-4 left-4" />
      </div>
      <div className="space-y-3 p-6">
        <div className="space-y-1">
          <h2 className="text-2xl leading-tight font-semibold">{week ? week.theme_title : featured.title}</h2>
          <p className="text-sm text-brand-ink/75">
            {week ? `${featured.title} · Week ${week.week_number} of ${featured.duration_weeks}` : featured.topic}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-brand-ink/10 pt-3 text-sm">
          <Countdown to={countdown.to} prefix={countdown.label} className="font-semibold tabular" />
          <span className="inline-flex items-center gap-1 font-medium whitespace-nowrap">
            See the campaign
            <ArrowUpRight
              className="size-4 transition-transform duration-200 ease-(--ease-out-strong) group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              aria-hidden
            />
          </span>
        </div>
      </div>
    </Link>
  );
}

/** The "this week" panel: the theme set large (the page's type moment), rules and live countdown. */
export function CurrentThemeCard({
  week,
  campaign,
  compact = false,
}: {
  week: PublicWeek;
  campaign: Pick<PublicCampaign, "slug" | "title" | "timezone" | "duration_weeks">;
  compact?: boolean;
}) {
  const image = campaignAssetUrl(week.theme_image_path);
  const deadline =
    week.status === "open"
      ? { to: week.submission_deadline, label: "Submissions close in" }
      : week.status === "voting"
        ? { to: week.voting_closes_at, label: "Voting closes in" }
        : { to: week.voting_opens_at, label: "Voting opens in" };
  return (
    <div className="overflow-hidden rounded-3xl border bg-card">
      <div className={cn("grid", image && "md:grid-cols-[1fr_1.1fr]")}>
        {image && (
          <div className="relative min-h-56">
            <Image src={image} alt="" fill sizes="(min-width: 768px) 45vw, 100vw" className="object-cover" />
          </div>
        )}
        <div className="flex flex-col gap-5 p-6 sm:p-8 md:p-10">
          <div className="flex flex-wrap items-center gap-2">
            <WeekStatusBadge status={week.status} />
            <span className="text-sm text-muted-foreground tabular">
              Week {week.week_number} of {campaign.duration_weeks}
            </span>
          </div>
          <h3 className="max-w-[18ch] text-4xl leading-[1.02] font-semibold sm:text-5xl md:text-6xl">
            {week.theme_title}
          </h3>
          {week.theme_description && <p className="max-w-[60ch] text-lg text-muted-foreground">{week.theme_description}</p>}
          {!compact && week.theme_instructions && (
            <p className="max-w-[65ch] text-sm whitespace-pre-line">{week.theme_instructions}</p>
          )}
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
            {week.allowed_media.includes("image") && week.max_images > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <Camera className="size-4" aria-hidden /> Up to {week.max_images} photo{week.max_images === 1 ? "" : "s"}
              </span>
            )}
            {week.allowed_media.includes("video") && week.max_videos > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <Video className="size-4" aria-hidden /> Up to {week.max_videos} video{week.max_videos === 1 ? "" : "s"}
              </span>
            )}
          </div>
          <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <Countdown to={deadline.to} prefix={deadline.label} className="text-base font-semibold tabular" />
            {compact && (
              <Link href={`/campaigns/${campaign.slug}`} className="group inline-flex items-center gap-1 text-sm font-medium text-primary">
                See the campaign
                <ArrowRight className="size-4 transition-transform duration-200 ease-(--ease-out-strong) group-hover:translate-x-0.5" aria-hidden />
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Week-by-week timeline: the rail between finished weeks is filled. */
export function WeekTimeline({ weeks, timezone }: { weeks: PublicWeek[]; timezone: string }) {
  const live = currentWeek(weeks);
  return (
    <ol className="relative">
      {weeks.map((week, i) => {
        const done = week.status === "closed";
        const current = live?.id === week.id;
        return (
          <li key={week.id} className="relative flex gap-4 pb-7 last:pb-0">
            {i < weeks.length - 1 && (
              <span aria-hidden className="absolute top-9 bottom-1 left-[15px] w-0.5 overflow-hidden rounded-full bg-border">
                <span className={cn("block h-full w-full origin-top bg-success", done ? "scale-y-100" : "scale-y-0")} />
              </span>
            )}
            <span
              className={cn(
                "relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold tabular",
                done && "border-success bg-success text-success-foreground",
                current && "border-primary bg-primary text-primary-foreground ring-4 ring-primary/15",
                !done && !current && "border-border bg-background text-muted-foreground",
              )}
            >
              {done ? <Check className="size-4" aria-hidden /> : week.week_number}
              <span className="sr-only">{done ? "Completed" : current ? "Current week" : "Upcoming"}</span>
            </span>
            <div className="min-w-0 space-y-1 pt-1">
              <p className={cn("leading-snug font-semibold", !done && !current && "text-muted-foreground")}>{week.theme_title}</p>
              <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
                <span className="tabular">Week {week.week_number}</span>
                <span aria-hidden>·</span>
                {formatRangeInZone(week.week_start, week.week_end, timezone)}
                {current && week.status === "open" && (
                  <span className="font-medium text-foreground">· submit by {formatDateTimeInZone(week.submission_deadline, timezone)}</span>
                )}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Hero panel on the campaign page: when registration opens and closes, a live
 * countdown to the next of those moments, and the way in.
 */
export function RegistrationPanel({
  campaign,
  canJoin,
  className,
}: {
  campaign: Pick<PublicCampaign, "slug" | "timezone" | "registration_opens_at" | "registration_closes_at" | "status">;
  canJoin: boolean;
  className?: string;
}) {
  const tz = campaign.timezone;
  const notYet = campaign.status === "published";
  const ended = ["completed", "archived", "cancelled"].includes(campaign.status);
  return (
    <div
      className={cn(
        "space-y-4 rounded-3xl bg-brand-cream p-6 text-brand-ink shadow-[0_24px_60px_-28px_rgb(22_19_13/0.55)] ring-1 ring-brand-ink/10",
        className,
      )}
    >
      <h2 className="text-xl font-semibold">Registration</h2>
      <dl className="grid grid-cols-2 gap-4 text-sm">
        <div>
          <dt className="text-brand-ink/70">Opens</dt>
          <dd className="font-semibold tabular">{formatDateTimeInZone(campaign.registration_opens_at, tz)}</dd>
        </div>
        <div>
          <dt className="text-brand-ink/70">Closes</dt>
          <dd className="font-semibold tabular">{formatDateTimeInZone(campaign.registration_closes_at, tz)}</dd>
        </div>
      </dl>
      {!ended && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-brand-ink/10 pt-4">
          <Countdown
            to={notYet ? campaign.registration_opens_at : campaign.registration_closes_at}
            prefix={notYet ? "Opens in" : "Closes in"}
            className="text-sm font-semibold tabular"
          />
          {canJoin ? (
            <Button asChild className="h-10 rounded-xl bg-[#c8102e] px-4 text-white hover:bg-brand-red-deep dark:bg-[#c8102e] dark:text-white dark:hover:bg-brand-red-deep">
              <Link href={`/portal/campaigns?join=${campaign.slug}`}>
                Take part <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
          ) : (
            <Button asChild variant="outline" className="h-10 rounded-xl border-brand-ink/20 bg-transparent px-4 text-brand-ink hover:bg-brand-ink/8 hover:text-brand-ink dark:border-brand-ink/20 dark:bg-transparent dark:text-brand-ink dark:hover:bg-brand-ink/8">
              <Link href="/register">Create an account</Link>
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
