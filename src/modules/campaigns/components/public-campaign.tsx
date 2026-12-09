import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CalendarDays, Camera, Check, Circle, Video } from "lucide-react";
import { cn } from "@/lib/utils";
import { campaignAssetUrl } from "@/lib/storage";
import { formatDateTimeInZone, formatRangeInZone } from "@/lib/datetime";
import { CampaignStatusBadge, WeekStatusBadge } from "./badges";
import { Countdown } from "./countdown";
import { currentWeek } from "../lib";
import type { PublicCampaign, PublicWeek } from "../server/public";

/** Card for campaign lists. */
export function CampaignCard({ campaign }: { campaign: PublicCampaign }) {
  const image = campaignAssetUrl(campaign.thumbnail_path ?? campaign.banner_path);
  const live = currentWeek(campaign.campaign_weeks);
  return (
    <Link
      href={`/campaigns/${campaign.slug}`}
      className="group flex flex-col overflow-hidden rounded-2xl border bg-card transition-shadow hover:shadow-lg focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-brand-yellow">
        {image ? (
          <Image
            src={image}
            alt=""
            fill
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div aria-hidden className="banner-arch absolute inset-x-[-10%] bottom-0 h-1/3 bg-brand-red" />
        )}
        <div className="absolute top-3 left-3">
          <CampaignStatusBadge status={campaign.status} />
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-5">
        <h3 className="text-xl font-semibold text-balance">{campaign.title}</h3>
        <p className="line-clamp-2 text-sm text-muted-foreground">{campaign.topic}</p>
        <div className="mt-auto flex items-center justify-between pt-3 text-sm">
          <span className="text-muted-foreground">
            {live ? `Week ${live.week_number} of ${campaign.duration_weeks}` : formatRangeInZone(campaign.start_date, campaign.end_date, campaign.timezone)}
          </span>
          <ArrowRight className="size-4 text-primary transition-transform group-hover:translate-x-0.5" />
        </div>
      </div>
    </Link>
  );
}

/** The "this week" panel: theme, rules and live countdown. */
export function CurrentThemeCard({ week, campaign, compact = false }: { week: PublicWeek; campaign: Pick<PublicCampaign, "slug" | "title" | "timezone" | "duration_weeks">; compact?: boolean }) {
  const image = campaignAssetUrl(week.theme_image_path);
  const deadline =
    week.status === "open"
      ? { to: week.submission_deadline, label: "Submissions close in" }
      : week.status === "voting"
        ? { to: week.voting_closes_at, label: "Voting closes in" }
        : { to: week.voting_opens_at, label: "Voting opens in" };
  return (
    <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
      <div className="grid md:grid-cols-[1.1fr_1fr]">
        <div className="relative min-h-48 bg-brand-yellow">
          {image ? (
            <Image src={image} alt="" fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />
          ) : (
            <div className="absolute inset-0 flex items-end p-6">
              <span className="font-display text-7xl font-semibold text-brand-ink/90 tabular">
                {String(week.week_number).padStart(2, "0")}
              </span>
            </div>
          )}
        </div>
        <div className="space-y-4 p-6 md:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
              Week {week.week_number} of {campaign.duration_weeks}
            </span>
            <WeekStatusBadge status={week.status} />
          </div>
          <h3 className="text-3xl font-semibold text-balance">{week.theme_title}</h3>
          {week.theme_description && <p className="text-muted-foreground text-pretty">{week.theme_description}</p>}
          {!compact && week.theme_instructions && (
            <p className="text-sm whitespace-pre-line text-pretty">{week.theme_instructions}</p>
          )}
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
            {week.allowed_media.includes("image") && week.max_images > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <Camera className="size-4" /> Up to {week.max_images} photo{week.max_images === 1 ? "" : "s"}
              </span>
            )}
            {week.allowed_media.includes("video") && week.max_videos > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <Video className="size-4" /> Up to {week.max_videos} video{week.max_videos === 1 ? "" : "s"}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <Countdown to={deadline.to} prefix={deadline.label} className="font-semibold tabular" />
            {compact && (
              <Link href={`/campaigns/${campaign.slug}`} className="text-sm font-medium text-primary hover:underline">
                See the campaign →
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Week-by-week timeline with completed / current / upcoming markers. */
export function WeekTimeline({ weeks, timezone }: { weeks: PublicWeek[]; timezone: string }) {
  const live = currentWeek(weeks);
  return (
    <ol className="relative space-y-1">
      {weeks.map((week, i) => {
        const done = week.status === "closed";
        const current = live?.id === week.id;
        return (
          <li key={week.id} className="relative flex gap-4 pb-6 last:pb-0">
            {i < weeks.length - 1 && (
              <span aria-hidden className="absolute top-8 bottom-0 left-[15px] w-px bg-border" />
            )}
            <span
              className={cn(
                "relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border-2",
                done && "border-success bg-success text-success-foreground",
                current && "border-primary bg-primary text-primary-foreground",
                !done && !current && "border-border bg-background text-muted-foreground",
              )}
            >
              {done ? <Check className="size-4" /> : current ? <Circle className="size-2.5 fill-current" /> : <span className="text-xs font-semibold tabular">{week.week_number}</span>}
              <span className="sr-only">{done ? "Completed" : current ? "Current week" : "Upcoming"}</span>
            </span>
            <div className="min-w-0 space-y-1 pt-0.5">
              <p className={cn("font-semibold", !done && !current && "text-muted-foreground")}>
                Week {week.week_number}: {week.theme_title}
              </p>
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <CalendarDays className="size-3.5" />
                {formatRangeInZone(week.week_start, week.week_end, timezone)}
                {current && week.status === "open" && ` · submit by ${formatDateTimeInZone(week.submission_deadline, timezone)}`}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
