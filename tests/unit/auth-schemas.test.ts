import { describe, expect, it } from "vitest";
import { profileSchema } from "@/modules/auth/schemas";
import { safeNext } from "@/lib/format";
import { fromDb, fromZod } from "@/lib/errors";

describe("profileSchema", () => {
  it("trims the name and allows an empty phone and bio", () => {
    const parsed = profileSchema.parse({ fullName: "  Ama Boateng ", phone: "", bio: "" });
    expect(parsed.fullName).toBe("Ama Boateng");
  });
  it("rejects short names, malformed phones and long bios", () => {
    expect(profileSchema.safeParse({ fullName: "A", phone: "", bio: "" }).success).toBe(false);
    expect(profileSchema.safeParse({ fullName: "Ama", phone: "call me", bio: "" }).success).toBe(false);
    expect(profileSchema.safeParse({ fullName: "Ama", phone: "", bio: "x".repeat(501) }).success).toBe(false);
  });
  it("accepts international phone formats", () => {
    expect(profileSchema.safeParse({ fullName: "Ama", phone: "+34 973 123 456", bio: "" }).success).toBe(true);
  });
});

describe("safeNext (open-redirect guard)", () => {
  it.each([
    ["/portal/profile", "/portal/profile"],
    ["https://evil.example", "/portal"],
    ["//evil.example", "/portal"],
    ["/\\evil.example", "/portal"],
    [null, "/portal"],
  ])("%s → %s", (input, expected) => {
    expect(safeNext(input)).toBe(expected);
  });
});

describe("error mapping", () => {
  it("collects zod field errors", () => {
    const result = fromZod(profileSchema.safeParse({ fullName: "A", phone: "", bio: "" }).error!);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.fieldErrors?.fullName?.[0]).toMatch(/full name/);
  });
  it("surfaces deliberate business-rule messages but hides unknown database errors", () => {
    const rule = fromDb({ code: "P0001", message: "Cannot remove the last super administrator" });
    const unknown = fromDb({ code: "XX000", message: "internal detail" });
    expect(!rule.ok && rule.error.message).toBe("Cannot remove the last super administrator");
    expect(!unknown.ok && unknown.error.message).not.toContain("internal detail");
  });
});
