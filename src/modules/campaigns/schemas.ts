import { z } from "zod";
import { isLocalDateTime } from "@/lib/datetime";

/**
 * Schemas are built for two date representations:
 *  - "form": datetime-local strings in the admin's browser zone (client validation)
 *  - "api":  ISO-8601 UTC strings (what Server Actions receive and re-validate)
 * Both parse with `new Date()`, so cross-field rules are identical.
 */
const localDateTime = z.string().refine(isLocalDateTime, "Enter a date and time");
const isoDateTime = z.iso.datetime({ offset: true, message: "Enter a date and time" });
type DT = typeof localDateTime | typeof isoDateTime;
const t = (v: string) => new Date(v).getTime();

const slug = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Use at least 3 characters")
  .max(80)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single hyphens");

const campaignText = {
  title: z.string().trim().min(3, "Enter a title").max(150),
  description: z.string().trim().max(5000),
  topic: z.string().trim().min(2, "Enter the campaign topic").max(200),
  objective: z.string().trim().max(2000),
  terms: z.string().trim().max(20000),
  timezone: z.string().trim().min(1).max(64),
};

function createCampaign(dt: DT) {
  return z
    .object({
      ...campaignText,
      slug,
      startDate: dt,
      durationWeeks: z.coerce.number().int().min(1, "At least 1 week").max(52, "At most 52 weeks"),
      registrationOpensAt: dt,
      registrationClosesAt: dt,
      adminEmail: z.union([z.literal(""), z.email("Enter a valid email")]),
    })
    .refine((v) => t(v.registrationClosesAt) > t(v.registrationOpensAt), {
      path: ["registrationClosesAt"],
      message: "Registration must close after it opens",
    })
    .refine((v) => t(v.registrationClosesAt) <= t(v.startDate) + v.durationWeeks * 7 * 86_400_000, {
      path: ["registrationClosesAt"],
      message: "Registration must close before the campaign ends",
    });
}
export const createCampaignFormSchema = createCampaign(localDateTime);
export const createCampaignSchema = createCampaign(isoDateTime);
export type CreateCampaignForm = z.input<typeof createCampaignFormSchema>;

function campaignDetails(dt: DT) {
  return z
    .object({ ...campaignText, slug, registrationOpensAt: dt, registrationClosesAt: dt })
    .refine((v) => t(v.registrationClosesAt) > t(v.registrationOpensAt), {
      path: ["registrationClosesAt"],
      message: "Registration must close after it opens",
    });
}
export const campaignDetailsFormSchema = campaignDetails(localDateTime);
export const campaignDetailsSchema = campaignDetails(isoDateTime);
export type CampaignDetailsForm = z.input<typeof campaignDetailsFormSchema>;

export const mediaKinds = z.array(z.enum(["image", "video"])).min(1, "Allow at least one media type");

function week(dt: DT) {
  return z
    .object({
      themeTitle: z.string().trim().min(2, "Enter a theme title").max(150),
      themeDescription: z.string().trim().max(2000),
      themeInstructions: z.string().trim().max(10000),
      weekStart: dt,
      weekEnd: dt,
      submissionOpensAt: dt,
      submissionDeadline: dt,
      votingOpensAt: dt,
      votingClosesAt: dt,
      allowedMedia: mediaKinds,
      maxImages: z.coerce.number().int().min(0).max(50),
      maxVideos: z.coerce.number().int().min(0).max(20),
      maxFileSizeMb: z.coerce.number().int().min(1).max(2048),
      maxVideoSeconds: z.coerce.number().int().min(5, "At least 5 seconds").max(600, "At most 10 minutes"),
    })
    .refine((v) => t(v.weekEnd) > t(v.weekStart), { path: ["weekEnd"], message: "Must be after the week starts" })
    .refine((v) => t(v.submissionDeadline) > t(v.submissionOpensAt), {
      path: ["submissionDeadline"],
      message: "Must be after submissions open",
    })
    .refine((v) => t(v.votingOpensAt) >= t(v.submissionOpensAt), {
      path: ["votingOpensAt"],
      message: "Voting can't open before submissions open",
    })
    .refine((v) => t(v.votingClosesAt) > t(v.votingOpensAt), {
      path: ["votingClosesAt"],
      message: "Must be after voting opens",
    })
    .refine((v) => v.maxImages + v.maxVideos > 0, { path: ["maxImages"], message: "Allow at least one file" });
}
export const weekFormSchema = week(localDateTime);
export const weekSchema = week(isoDateTime);
export type WeekForm = z.input<typeof weekFormSchema>;

export const settingsSchema = z
  .object({
    strategy: z.enum(["per_participant_per_week", "once_per_week", "multiple"]),
    dailyCap: z.coerce.number().int().min(1).max(1000),
    rateLimitPerMinute: z.coerce.number().int().min(1).max(600),
    publicVoteTotals: z.boolean(),
    participantsCanVote: z.boolean(),
    ipVotesPerParticipantWeek: z.coerce.number().int().min(1).max(1000),
    ipVotesPerHour: z.coerce.number().int().min(1).max(10000),
    defaultAllowedMedia: mediaKinds,
    defaultMaxImages: z.coerce.number().int().min(0).max(50),
    defaultMaxVideos: z.coerce.number().int().min(0).max(20),
    defaultMaxFileSizeMb: z.coerce.number().int().min(1).max(2048),
  })
  .refine((v) => v.defaultMaxImages + v.defaultMaxVideos > 0, {
    path: ["defaultMaxImages"],
    message: "Allow at least one file",
  });
export type SettingsForm = z.input<typeof settingsSchema>;

export const staffSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email")),
  role: z.enum(["campaign_admin", "moderator"]),
  canEditVoting: z.boolean(),
});
export type StaffForm = z.input<typeof staffSchema>;

export const statusActionSchema = z.object({
  action: z.enum(["publish", "pause", "resume", "complete", "archive", "cancel"]),
  reason: z.string().trim().max(500).optional(),
});
export const weekActionSchema = z.enum(["publish", "unpublish", "close_submissions", "open_voting", "close_voting"]);
