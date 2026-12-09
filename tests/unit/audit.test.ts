import { describe, expect, it } from "vitest";
import { describeAudit } from "@/modules/users/audit";
import { AUDIT_CATEGORIES } from "@/modules/users/schemas";

const entry = (action: string, diff: unknown = {}, subject: string | null = "Ama Mensah") => ({
  action,
  diff,
  subject_name: subject,
  campaign_title: "Summer",
});

describe("describeAudit", () => {
  it("describes people, roles and staff changes", () => {
    expect(describeAudit(entry("role.granted"))).toEqual({ text: "Made Ama Mensah a super admin" });
    expect(describeAudit(entry("account.suspended", { reason: "Spam" }))).toEqual({ text: "Suspended Ama Mensah's account", detail: "Spam" });
    expect(describeAudit(entry("staff.assigned", { role: "moderator", permissions: { can_edit_voting: true } })).text).toBe(
      "Added Ama Mensah as moderator who can edit voting",
    );
    expect(describeAudit(entry("staff.updated", { role: "campaign_admin", permissions: {} })).text).toBe(
      "Changed Ama Mensah's role to campaign admin",
    );
    expect(describeAudit(entry("staff.removed", {}, null)).text).toBe("Removed a user from the campaign staff");
  });

  it("describes settings, campaigns and exports", () => {
    expect(describeAudit(entry("setting.updated", { key: "maintenance_banner", from: null, to: "Down at 10" }))).toEqual({
      text: "Changed the site banner",
      detail: "nothing → “Down at 10”",
    });
    expect(describeAudit(entry("campaign.pause", { reason: "Review" }))).toEqual({ text: "Paused the campaign", detail: "Review" });
    expect(describeAudit(entry("week.deleted", { week_number: 3 })).text).toBe("Deleted week 3");
    expect(describeAudit(entry("report.exported", { report: "weekly-votes", format: "xlsx", rows: 12 }))).toEqual({
      text: "Downloaded the weekly votes report (Excel)",
      detail: "12 rows",
    });
    expect(describeAudit(entry("media.export_requested", { files: 1 })).detail).toBe("1 file");
  });

  it("falls back to the raw action and tolerates odd diffs", () => {
    expect(describeAudit(entry("brand_new.thing", null)).text).toBe("brand_new.thing");
    expect(describeAudit(entry("campaign.created", "not an object")).text).toBe("Created the campaign “”");
  });

  it("has a filter category for every action family the database writes", () => {
    for (const c of ["account", "role", "staff", "setting", "settings", "campaign", "week", "weeks", "participant", "submission", "media", "report", "tallies"]) {
      expect(AUDIT_CATEGORIES).toHaveProperty(c);
    }
  });
});
