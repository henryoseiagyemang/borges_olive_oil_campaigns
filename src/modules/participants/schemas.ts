import { z } from "zod";

export const becomeParticipantSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name").max(120),
  phone: z
    .string()
    .trim()
    .min(1, "We need a phone number to contact winners")
    .regex(/^\+?[0-9 ()-]{7,20}$/, "Enter a valid phone number, e.g. +44 20 7946 0958"),
  bio: z.string().trim().max(500, "Keep your bio under 500 characters"),
});
export type BecomeParticipantInput = z.infer<typeof becomeParticipantSchema>;

export const joinCampaignSchema = z.object({
  campaignId: z.uuid(),
  acceptTerms: z.literal(true, { message: "You need to accept the terms to join" }),
});

export const reasonSchema = z.string().trim().min(3, "Give a short reason").max(500);

export const participantFiltersSchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  campaign: z.uuid().optional().catch(undefined),
  status: z.enum(["active", "disqualified", "withdrawn"]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(1000).catch(1),
});
export type ParticipantFilters = z.infer<typeof participantFiltersSchema>;

export const PARTICIPANTS_PAGE_SIZE = 25;
