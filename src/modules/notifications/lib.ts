import type { NotificationType } from "@/types/notifications";

/** Every notification type, how it's described in settings, and who receives it. */
export const NOTIFICATION_TYPES: Record<
  NotificationType,
  { label: string; description: string; audience: "participants" | "everyone" | "staff" | "you"; configurable: boolean }
> = {
  campaign_published: { label: "New campaigns", description: "When a new campaign is announced.", audience: "everyone", configurable: true },
  registration_opened: { label: "Registration opens", description: "When you can join a campaign.", audience: "everyone", configurable: true },
  week_published: { label: "New weekly theme", description: "When a new week opens for entries in your campaigns.", audience: "participants", configurable: true },
  submission_received: { label: "Entry received", description: "Confirmation when you submit an entry.", audience: "participants", configurable: true },
  submission_approved: { label: "Entry approved", description: "When your entry goes live in the gallery.", audience: "participants", configurable: true },
  submission_rejected: { label: "Changes requested", description: "When the team asks you to update an entry.", audience: "participants", configurable: true },
  submission_deadline_soon: { label: "Deadline reminder", description: "A day before the deadline if you haven't entered yet.", audience: "participants", configurable: true },
  voting_opened: { label: "Voting opens", description: "When voting starts for a week you entered.", audience: "participants", configurable: true },
  voting_closing_soon: { label: "Voting closing soon", description: "A day before voting closes on your entry.", audience: "participants", configurable: true },
  campaign_completed: { label: "Campaign ended", description: "When a campaign you're in finishes.", audience: "participants", configurable: true },
  final_leaderboard: { label: "Final results", description: "When the final leaderboard is published.", audience: "participants", configurable: true },
  export_ready: { label: "Media exports", description: "When a ZIP export you requested is ready.", audience: "staff", configurable: true },
  system: { label: "Account notices", description: "Important account messages (always on).", audience: "you", configurable: false },
};

export const CONFIGURABLE_TYPES = (Object.keys(NOTIFICATION_TYPES) as NotificationType[]).filter(
  (t) => NOTIFICATION_TYPES[t].configurable,
);

export type NotificationItem = {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
};
