import { z } from "zod";

export const USER_ROLE_FILTERS = {
  super_admin: "Super admins",
  staff: "Campaign staff",
  participant: "Participants",
  none: "No role (voters, new sign-ins)",
} as const;

export const userFiltersSchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  role: z.enum(["super_admin", "staff", "participant", "none"]).optional().catch(undefined),
  status: z.enum(["active", "suspended"]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(1000).catch(1),
});
export type UserFilters = z.infer<typeof userFiltersSchema>;
export const USERS_PAGE_SIZE = 25;

/** Audit categories: the part of the action before the dot. */
export const AUDIT_CATEGORIES = {
  account: "Accounts",
  role: "Super admin roles",
  staff: "Campaign staff",
  setting: "Platform settings",
  campaign: "Campaigns",
  settings: "Campaign settings",
  week: "Weeks",
  weeks: "Week order",
  participant: "Participants",
  submission: "Submissions",
  media: "Media exports",
  report: "Reports",
  tallies: "Vote tallies",
} as const;

export const auditFiltersSchema = z.object({
  campaign: z.uuid().optional().catch(undefined),
  action: z.enum(Object.keys(AUDIT_CATEGORIES) as [keyof typeof AUDIT_CATEGORIES, ...(keyof typeof AUDIT_CATEGORIES)[]]).optional().catch(undefined),
  user: z.uuid().optional().catch(undefined),
  before: z.iso.datetime({ offset: true }).optional().catch(undefined),
  beforeId: z.uuid().optional().catch(undefined),
});
export type AuditFilters = z.infer<typeof auditFiltersSchema>;
export const AUDIT_PAGE_SIZE = 50;

/** Editable platform settings (others are managed by the deployment). */
export const settingsSchema = z.object({
  support_email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address").max(254)),
  default_timezone: z.string().trim().min(1, "Choose a time zone").max(64),
  maintenance_banner: z.string().trim().max(200, "Keep the banner under 200 characters"),
});
export type SettingsForm = z.input<typeof settingsSchema>;
export const SETTING_KEYS = ["support_email", "default_timezone", "maintenance_banner"] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];
