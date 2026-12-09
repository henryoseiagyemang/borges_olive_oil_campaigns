/** Must match the CHECK constraint on public.notifications.type. */
export type NotificationType =
  | "campaign_published"
  | "registration_opened"
  | "week_published"
  | "submission_received"
  | "submission_approved"
  | "submission_rejected"
  | "submission_deadline_soon"
  | "voting_opened"
  | "voting_closing_soon"
  | "campaign_completed"
  | "final_leaderboard"
  | "export_ready"
  | "system";
