import { describe, expect, it } from "vitest";
import { campaignActions, currentWeek, slugify, weekActions } from "@/modules/campaigns/lib";
import { createCampaignSchema, settingsSchema, weekFormSchema, weekSchema } from "@/modules/campaigns/schemas";

const baseCampaign = {
  title: "Mediterranean Moments",
  slug: "mediterranean-moments",
  description: "",
  topic: "Olive oil every day",
  objective: "",
  terms: "",
  timezone: "Europe/Madrid",
  startDate: "2027-01-04T08:00:00.000Z",
  durationWeeks: 4,
  registrationOpensAt: "2026-12-28T08:00:00.000Z",
  registrationClosesAt: "2027-01-11T08:00:00.000Z",
  adminEmail: "",
};

describe("createCampaignSchema", () => {
  it("accepts a valid campaign", () => {
    expect(createCampaignSchema.safeParse(baseCampaign).success).toBe(true);
  });
  it("rejects registration closing after the campaign ends", () => {
    const r = createCampaignSchema.safeParse({ ...baseCampaign, registrationClosesAt: "2027-03-01T08:00:00.000Z" });
    expect(r.success).toBe(false);
    expect(r.error!.issues[0].path).toEqual(["registrationClosesAt"]);
  });
  it("rejects malformed slugs and out-of-range durations", () => {
    expect(createCampaignSchema.safeParse({ ...baseCampaign, slug: "Bad Slug" }).success).toBe(false);
    expect(createCampaignSchema.safeParse({ ...baseCampaign, durationWeeks: 53 }).success).toBe(false);
  });
  it("requires ISO dates on the server", () => {
    expect(createCampaignSchema.safeParse({ ...baseCampaign, startDate: "2027-01-04T08:00" }).success).toBe(false);
  });
});

const week = {
  themeTitle: "Breakfast rituals",
  themeDescription: "",
  themeInstructions: "",
  weekStart: "2027-01-04T08:00",
  weekEnd: "2027-01-11T08:00",
  submissionOpensAt: "2027-01-04T08:00",
  submissionDeadline: "2027-01-09T08:00",
  votingOpensAt: "2027-01-09T08:00",
  votingClosesAt: "2027-01-11T08:00",
  allowedMedia: ["image", "video"],
  maxImages: 5,
  maxVideos: 1,
  maxFileSizeMb: 50,
  maxVideoSeconds: 90,
};

describe("weekFormSchema", () => {
  it("accepts the default window layout", () => {
    expect(weekFormSchema.safeParse(week).success).toBe(true);
  });
  it.each([
    [{ submissionDeadline: "2027-01-03T08:00" }, "submissionDeadline"],
    [{ votingOpensAt: "2027-01-03T08:00" }, "votingOpensAt"],
    [{ votingClosesAt: "2027-01-08T08:00" }, "votingClosesAt"],
    [{ maxImages: 0, maxVideos: 0 }, "maxImages"],
    [{ allowedMedia: [] }, "allowedMedia"],
  ])("rejects %o", (patch, path) => {
    const r = weekFormSchema.safeParse({ ...week, ...patch });
    expect(r.success).toBe(false);
    expect(r.error!.issues.map((i) => i.path[0])).toContain(path);
  });
  it("the API schema expects ISO strings", () => {
    expect(weekSchema.safeParse(week).success).toBe(false);
  });
});

describe("settingsSchema", () => {
  it("coerces numeric inputs from forms", () => {
    const r = settingsSchema.parse({
      strategy: "multiple",
      dailyCap: "10",
      rateLimitPerMinute: "20",
      publicVoteTotals: true,
      participantsCanVote: false,
      ipVotesPerParticipantWeek: "5",
      ipVotesPerHour: "60",
      defaultAllowedMedia: ["image"],
      defaultMaxImages: "3",
      defaultMaxVideos: "0",
      defaultMaxFileSizeMb: "25",
    });
    expect(r.dailyCap).toBe(10);
  });
});

describe("status rules (mirror the database state machine)", () => {
  it("offers the right campaign actions", () => {
    expect(campaignActions("draft")).toEqual(["publish", "cancel"]);
    expect(campaignActions("active")).toEqual(["pause", "complete", "cancel"]);
    expect(campaignActions("paused")).toContain("resume");
    expect(campaignActions("archived")).toEqual([]);
  });
  it("offers the right week actions", () => {
    expect(weekActions("draft", "draft", false)).toEqual(["publish"]);
    expect(weekActions("scheduled", "upcoming", false)).toEqual(["unpublish"]);
    expect(weekActions("open", "active", true)).toEqual(["close_submissions", "open_voting"]);
    expect(weekActions("open", "upcoming", true)).toEqual(["close_submissions"]);
    expect(weekActions("voting", "active", true)).toEqual(["close_voting"]);
    expect(weekActions("open", "cancelled", true)).toEqual([]);
  });
  it("picks the earliest live week as the current one", () => {
    const weeks = [
      { week_number: 1, status: "closed" as const },
      { week_number: 3, status: "open" as const },
      { week_number: 2, status: "voting" as const },
    ];
    expect(currentWeek(weeks)?.week_number).toBe(2);
    expect(currentWeek([{ week_number: 1, status: "scheduled" as const }])).toBeUndefined();
  });
});

describe("slugify", () => {
  it("makes URL-safe slugs from titles", () => {
    expect(slugify("Momentos Mediterráneos — 2027!")).toBe("momentos-mediterraneos-2027");
  });
});
