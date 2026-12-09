import { describe, expect, it } from "vitest";
import { isRegistrationOpen } from "@/modules/campaigns/lib";
import { becomeParticipantSchema, joinCampaignSchema, participantFiltersSchema } from "@/modules/participants/schemas";

describe("becomeParticipantSchema", () => {
  it("requires a valid phone number", () => {
    expect(becomeParticipantSchema.safeParse({ fullName: "Ama Mensah", phone: "", bio: "" }).success).toBe(false);
    expect(becomeParticipantSchema.safeParse({ fullName: "Ama Mensah", phone: "call me", bio: "" }).success).toBe(false);
    expect(becomeParticipantSchema.safeParse({ fullName: "Ama Mensah", phone: "+34 973 12 34 56", bio: "" }).success).toBe(true);
  });
});

describe("joinCampaignSchema", () => {
  it("only accepts an explicit acceptance of the terms", () => {
    const campaignId = "6f1c1d0e-8d55-4c86-9d6b-6f3d2c5e9a01";
    expect(joinCampaignSchema.safeParse({ campaignId, acceptTerms: false }).success).toBe(false);
    expect(joinCampaignSchema.safeParse({ campaignId, acceptTerms: "true" }).success).toBe(false);
    expect(joinCampaignSchema.safeParse({ campaignId, acceptTerms: true }).success).toBe(true);
  });
});

describe("participantFiltersSchema", () => {
  it("drops invalid URL filters instead of failing the page", () => {
    expect(participantFiltersSchema.parse({ campaign: "nope", status: "banned", page: "-3" })).toEqual({
      q: undefined,
      campaign: undefined,
      status: undefined,
      page: 1,
    });
    expect(participantFiltersSchema.parse({ q: " kofi ", page: "2" })).toMatchObject({ q: "kofi", page: 2 });
  });
});

describe("isRegistrationOpen", () => {
  const at = Date.parse("2027-01-10T12:00:00Z");
  const c = (status: "upcoming" | "active" | "published" | "paused", opens: string, closes: string) => ({
    status,
    registration_opens_at: opens,
    registration_closes_at: closes,
  });
  it("is open only between the dates for upcoming or active campaigns", () => {
    expect(isRegistrationOpen(c("active", "2027-01-01T00:00:00Z", "2027-01-20T00:00:00Z"), at)).toBe(true);
    expect(isRegistrationOpen(c("upcoming", "2027-01-01T00:00:00Z", "2027-01-20T00:00:00Z"), at)).toBe(true);
    expect(isRegistrationOpen(c("paused", "2027-01-01T00:00:00Z", "2027-01-20T00:00:00Z"), at)).toBe(false);
    expect(isRegistrationOpen(c("active", "2027-01-11T00:00:00Z", "2027-01-20T00:00:00Z"), at)).toBe(false);
    expect(isRegistrationOpen(c("active", "2027-01-01T00:00:00Z", "2027-01-10T12:00:00Z"), at)).toBe(false);
  });
});
