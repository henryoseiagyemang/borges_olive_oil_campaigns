import type { Enums } from "@/types/database";
import type { Tone } from "@/components/shared/status-badge";

export type CampaignStatus = Enums<"campaign_status">;
export type WeekStatus = Enums<"week_status">;
export type MediaKind = Enums<"media_kind">;
export type CampaignRole = Enums<"campaign_role">;
export type { Tone };

export const CAMPAIGN_STATUS: Record<CampaignStatus, { label: string; tone: Tone; description: string }> = {
  draft: { label: "Draft", tone: "neutral", description: "Only staff can see it." },
  published: { label: "Published", tone: "info", description: "Announced; registration hasn't opened yet." },
  upcoming: { label: "Upcoming", tone: "info", description: "Registration is open; the first week hasn't started." },
  active: { label: "Active", tone: "success", description: "Running now." },
  paused: { label: "Paused", tone: "warning", description: "Temporarily stopped: no submissions or votes." },
  completed: { label: "Completed", tone: "brand", description: "Finished. Results are final." },
  archived: { label: "Archived", tone: "neutral", description: "Kept for the record." },
  cancelled: { label: "Cancelled", tone: "danger", description: "Stopped and hidden from the public." },
};

export const WEEK_STATUS: Record<WeekStatus, { label: string; tone: Tone }> = {
  draft: { label: "Draft", tone: "neutral" },
  scheduled: { label: "Upcoming", tone: "info" },
  open: { label: "Submissions open", tone: "success" },
  submissions_closed: { label: "Submissions closed", tone: "warning" },
  voting: { label: "Voting open", tone: "brand" },
  closed: { label: "Completed", tone: "neutral" },
};

/** Mirrors campaign_is_public() in the database. */
export const campaignIsPublic = (status: CampaignStatus) =>
  ["published", "upcoming", "active", "paused", "completed", "archived"].includes(status);

/** Whether a campaign accepts new participants right now (mirrors join_campaign()). */
export function isRegistrationOpen(
  c: { status: CampaignStatus; registration_opens_at: string; registration_closes_at: string },
  at: number = Date.now(),
) {
  return (
    (c.status === "upcoming" || c.status === "active") &&
    new Date(c.registration_opens_at).getTime() <= at &&
    new Date(c.registration_closes_at).getTime() > at
  );
}

export type CampaignAction = "publish" | "pause" | "resume" | "complete" | "archive" | "cancel";

/** Mirrors set_campaign_status() so the UI only offers valid actions. */
export function campaignActions(status: CampaignStatus): CampaignAction[] {
  switch (status) {
    case "draft":
      return ["publish", "cancel"];
    case "published":
    case "upcoming":
      return ["pause", "cancel"];
    case "active":
      return ["pause", "complete", "cancel"];
    case "paused":
      return ["resume", "complete", "cancel"];
    case "completed":
      return ["archive"];
    case "cancelled":
      return ["archive"];
    default:
      return [];
  }
}

export const CAMPAIGN_ACTION_LABEL: Record<CampaignAction, string> = {
  publish: "Publish",
  pause: "Pause",
  resume: "Resume",
  complete: "End early",
  archive: "Archive",
  cancel: "Cancel campaign",
};

export type WeekAction = "publish" | "unpublish" | "close_submissions" | "open_voting" | "close_voting";

/** Mirrors set_week_status(). `started` = submission window has opened. */
export function weekActions(status: WeekStatus, campaignStatus: CampaignStatus, started: boolean): WeekAction[] {
  if (campaignStatus === "archived" || campaignStatus === "cancelled") return [];
  const actions: WeekAction[] = [];
  if (status === "draft") actions.push("publish");
  if (status === "scheduled" && !started) actions.push("unpublish");
  if (status === "open") actions.push("close_submissions");
  if ((status === "open" || status === "submissions_closed") && campaignStatus === "active") actions.push("open_voting");
  if (status === "voting") actions.push("close_voting");
  return actions;
}

export const WEEK_ACTION_LABEL: Record<WeekAction, string> = {
  publish: "Publish theme",
  unpublish: "Unpublish",
  close_submissions: "Close submissions now",
  open_voting: "Open voting now",
  close_voting: "Close voting now",
};

/** The week the public should see as "this week" (first one that's live). */
export function currentWeek<T extends { status: WeekStatus; week_number: number }>(weeks: T[]): T | undefined {
  const live = weeks.filter((w) => w.status === "open" || w.status === "submissions_closed" || w.status === "voting");
  return live.sort((a, b) => a.week_number - b.week_number)[0];
}

export const slugify = (title: string) =>
  title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
