import { beforeAll, describe, expect, it } from "vitest";
import { as, asCommit, createTestDb, createUser, makeSuperAdmin, rejects, type Db } from "./harness";

let db: Db;
let superAdmin: string;
let admin: string;
let moderator: string;
let member: string;
let otherAdmin: string;
let campaign: string;
let other: string;

const DAY = 86_400_000;
const iso = (d: number) => new Date(Date.now() + d * DAY).toISOString();
const ctx = (id: string) => ({ role: "authenticated" as const, userId: id });

async function makeCampaign(slug: string, adminId: string) {
  return asCommit(db, ctx(superAdmin), async (tx) =>
    (
      await tx.query<{ id: string }>(`select public.create_campaign_with_weeks($1) as id`, [
        { title: slug, slug, topic: "Users and settings", start_date: iso(3), duration_weeks: 2,
          registration_opens_at: iso(-1), registration_closes_at: iso(5), admin_user_id: adminId },
      ])
    ).rows[0].id,
  );
}

const notifications = async (userId: string) =>
  (await db.query<{ title: string }>(`select title from public.notifications where user_id = $1 order by created_at`, [userId])).rows.map((r) => r.title);

beforeAll(async () => {
  db = await createTestDb();
  superAdmin = await createUser(db, { email: "super@example.com", fullName: "Sam Super" });
  await makeSuperAdmin(db, superAdmin);
  admin = await createUser(db, { email: "admin@example.com", fullName: "Ada Admin" });
  moderator = await createUser(db, { email: "mod@example.com", fullName: "Moe Moderator" });
  member = await createUser(db, { email: "member@example.com", fullName: "Mia Member" });
  otherAdmin = await createUser(db, { email: "other@example.com", fullName: "Ola Other" });
  campaign = await makeCampaign("users-a", admin);
  other = await makeCampaign("users-b", otherAdmin);
  await asCommit(db, ctx(member), (tx) => tx.query(`select public.become_participant('Mia Member', '+233200000000', null)`));
}, 180_000);

describe("user directory", () => {
  it("lists, searches and filters users for super admins only", async () => {
    type Row = { email: string; is_super_admin: boolean; staff_campaigns: number; participant_number: string | null; total: string };
    const list = (args: unknown[]) =>
      as(db, ctx(superAdmin), async (tx) => (await tx.query<Row>(`select * from public.admin_list_users($1, $2, $3, $4, $5)`, args)).rows);

    const all = await list([null, null, null, 25, 0]);
    expect(all).toHaveLength(5);
    expect(Number(all[0].total)).toBe(5);
    expect((await list(["ADA", null, null, 25, 0])).map((r) => r.email)).toEqual(["admin@example.com"]);
    expect((await list([null, "super_admin", null, 25, 0])).map((r) => r.email)).toEqual(["super@example.com"]);
    expect((await list([null, "staff", null, 25, 0])).map((r) => r.email).sort()).toEqual(["admin@example.com", "other@example.com"]);
    const participants = await list([null, "participant", null, 25, 0]);
    expect(participants.map((r) => r.email)).toEqual(["member@example.com"]);
    expect((await list([participants[0].participant_number, null, null, 25, 0])).map((r) => r.email)).toEqual(["member@example.com"]);
    expect((await list([null, "none", null, 25, 0])).map((r) => r.email)).toEqual(["mod@example.com"]);
    // LIKE wildcards are matched literally.
    expect(await list(["%", null, null, 25, 0])).toHaveLength(0);
    // Paging keeps the total.
    const page2 = await list([null, null, null, 2, 4]);
    expect(page2).toHaveLength(1);
    expect(Number(page2[0].total)).toBe(5);

    expect(await rejects(as(db, ctx(admin), (tx) => tx.query(`select * from public.admin_list_users()`)))).toMatch(/super administrators/);
    expect(await rejects(as(db, { role: "anon" }, (tx) => tx.query(`select * from public.admin_list_users()`)))).toMatch(/permission denied/);
  });

  it("returns a user's roles, staff assignments and participation", async () => {
    const detail = await as(db, ctx(superAdmin), async (tx) =>
      (await tx.query<{ u: Record<string, unknown> }>(`select public.admin_get_user($1) as u`, [admin])).rows[0].u,
    );
    expect(detail).toMatchObject({ email: "admin@example.com", is_super_admin: false, participant: null });
    expect(detail.staff).toEqual([expect.objectContaining({ campaign_id: campaign, role: "campaign_admin" })]);
    expect(await rejects(as(db, ctx(admin), (tx) => tx.query(`select public.admin_get_user($1)`, [member])))).toMatch(/super administrators/);
  });
});

describe("role grants", () => {
  it("grants and revokes super admin with notifications, never leaving zero admins", async () => {
    await asCommit(db, ctx(superAdmin), (tx) => tx.query(`select public.grant_super_admin($1)`, [moderator]));
    // Granting twice is a no-op (one audit row, one notification).
    await asCommit(db, ctx(superAdmin), (tx) => tx.query(`select public.grant_super_admin($1)`, [moderator]));
    expect(await notifications(moderator)).toEqual(["You're now a super administrator"]);

    // The new admin's access applies immediately.
    const sees = await as(db, ctx(moderator), async (tx) => (await tx.query(`select * from public.admin_list_users()`)).rows.length);
    expect(sees).toBe(5);

    await asCommit(db, ctx(superAdmin), (tx) => tx.query(`select public.revoke_super_admin($1)`, [moderator]));
    expect(await notifications(moderator)).toContain("Your super administrator access was removed");
    expect(await rejects(as(db, ctx(moderator), (tx) => tx.query(`select * from public.admin_list_users()`)))).toMatch(/super administrators/);

    expect(await rejects(as(db, ctx(superAdmin), (tx) => tx.query(`select public.revoke_super_admin($1)`, [superAdmin])))).toMatch(/last super administrator/);
  });

  it("refuses to make a suspended account a super admin", async () => {
    await db.query(`update public.profiles set account_status = 'suspended', suspended_reason = 'test' where id = $1`, [otherAdmin]);
    try {
      expect(await rejects(as(db, ctx(superAdmin), (tx) => tx.query(`select public.grant_super_admin($1)`, [otherAdmin])))).toMatch(/active accounts/);
    } finally {
      await db.query(`update public.profiles set account_status = 'active', suspended_reason = null where id = $1`, [otherAdmin]);
    }
  });
});

describe("campaign staff", () => {
  it("assigns, edits and removes staff with normalised permissions, audit and notifications", async () => {
    // Campaign admins never carry the moderator-only flag.
    await asCommit(db, ctx(superAdmin), (tx) =>
      tx.query(`select public.assign_campaign_staff($1, 'mod@example.com', 'moderator', '{"can_edit_voting":true,"junk":1}')`, [campaign]),
    );
    const perms = async () =>
      (await db.query<{ role: string; permissions: object }>(`select role, permissions from public.campaign_admins where campaign_id = $1 and user_id = $2`, [campaign, moderator])).rows[0];
    expect(await perms()).toEqual({ role: "moderator", permissions: { can_edit_voting: true } });
    const canEdit = async () => as(db, ctx(moderator), async (tx) => (await tx.query<{ ok: boolean }>(`select public.can_edit_voting($1) as ok`, [campaign])).rows[0].ok);
    expect(await canEdit()).toBe(true);

    await asCommit(db, ctx(superAdmin), (tx) => tx.query(`select public.update_campaign_staff($1, $2, 'moderator', false)`, [campaign, moderator]));
    expect(await perms()).toEqual({ role: "moderator", permissions: {} });
    expect(await canEdit()).toBe(false);

    await asCommit(db, ctx(superAdmin), (tx) => tx.query(`select public.update_campaign_staff($1, $2, 'campaign_admin', true)`, [campaign, moderator]));
    expect(await perms()).toEqual({ role: "campaign_admin", permissions: {} });
    // Unchanged edits don't spam the audit log or the person.
    await asCommit(db, ctx(superAdmin), (tx) => tx.query(`select public.update_campaign_staff($1, $2, 'campaign_admin', false)`, [campaign, moderator]));

    expect(await rejects(as(db, ctx(admin), (tx) => tx.query(`select public.update_campaign_staff($1, $2, 'moderator', false)`, [campaign, moderator])))).toMatch(/super administrators/);
    expect(await rejects(as(db, ctx(superAdmin), (tx) => tx.query(`select public.update_campaign_staff($1, $2, 'moderator', false)`, [campaign, member])))).toMatch(/isn't on this campaign/);

    await asCommit(db, ctx(superAdmin), (tx) => tx.query(`select public.remove_campaign_staff($1, $2)`, [campaign, moderator]));
    await asCommit(db, ctx(superAdmin), (tx) => tx.query(`select public.remove_campaign_staff($1, $2)`, [campaign, moderator]));

    const actions = (await db.query<{ action: string }>(
      `select action from public.audit_logs where campaign_id = $1 and action like 'staff.%' order by created_at, action`, [campaign],
    )).rows.map((r) => r.action);
    expect(actions).toEqual(["staff.assigned", "staff.updated", "staff.updated", "staff.removed"]);
    const titles = await notifications(moderator);
    expect(titles.filter((t) => t.includes("users-a"))).toEqual([
      "You've been added to users-a",
      "Your role on users-a changed",
      "Your role on users-a changed",
      "You've been removed from users-a",
    ]);
  });
});

describe("platform settings", () => {
  const update = (who: string, key: string, value: unknown) =>
    as(db, ctx(who), async (tx) => (await tx.query<{ v: unknown }>(`select public.update_platform_setting($1, $2) as v`, [key, JSON.stringify(value)])).rows[0].v);

  it("validates and normalises each setting", async () => {
    expect(await update(superAdmin, "support_email", "  Help@Borges.example ")).toBe("help@borges.example");
    expect(await rejects(update(superAdmin, "support_email", "not-an-email"))).toMatch(/valid email/);
    expect(await update(superAdmin, "default_timezone", "Africa/Accra")).toBe("Africa/Accra");
    expect(await rejects(update(superAdmin, "default_timezone", "Mars/Olympus"))).toMatch(/valid time zone/);
    expect(await update(superAdmin, "maintenance_banner", "  Voting pauses at 22:00  ")).toBe("Voting pauses at 22:00");
    expect(await update(superAdmin, "maintenance_banner", "   ")).toBeNull();
    expect(await update(superAdmin, "maintenance_banner", null)).toBeNull();
    expect(await rejects(update(superAdmin, "maintenance_banner", "x".repeat(201)))).toMatch(/200 characters/);
    expect(await rejects(update(superAdmin, "notification_channels", ["in_app", "email"]))).toMatch(/managed by the deployment/);
    expect(await rejects(update(superAdmin, "nope", "x"))).toMatch(/Unknown setting/);
  });

  it("is super-admin only, audited, and the table can't be written directly", async () => {
    expect(await rejects(update(admin, "support_email", "a@b.co"))).toMatch(/super administrators/);
    const direct = await rejects(
      as(db, ctx(superAdmin), (tx) => tx.query(`update public.platform_settings set value = '"x@y.z"' where key = 'support_email'`)),
    );
    expect(direct).toMatch(/permission denied/);

    await asCommit(db, ctx(superAdmin), (tx) => tx.query(`select public.update_platform_setting('support_email', '"team@borges.example"')`));
    // Saving the same value again doesn't add a row.
    await asCommit(db, ctx(superAdmin), (tx) => tx.query(`select public.update_platform_setting('support_email', '"team@borges.example"')`));
    const audit = (await db.query<{ diff: { key: string; to: string } }>(`select diff from public.audit_logs where action = 'setting.updated'`)).rows;
    expect(audit).toEqual([{ diff: expect.objectContaining({ key: "support_email", to: "team@borges.example" }) }]);
    const anonSees = await as(db, { role: "anon" }, async (tx) =>
      (await tx.query<{ value: string }>(`select value from public.platform_settings where key = 'support_email'`)).rows[0].value,
    );
    expect(anonSees).toBe("team@borges.example");
  });
});

describe("audit log viewer", () => {
  type Entry = { action: string; campaign_id: string | null; actor_name: string | null; actor_email: string | null; subject_name: string | null; created_at: string; id: string };
  const feed = (who: string, args: unknown[] = []) =>
    as(db, ctx(who), async (tx) =>
      (await tx.query<Entry>(`select * from public.list_audit_logs($1, $2, $3, $4, $5, $6, $7)`, [...args, ...Array(7 - args.length).fill(null)])).rows,
    );

  it("shows super admins everything, with names resolved", async () => {
    const all = await feed(superAdmin);
    expect(all.some((e) => e.action === "setting.updated")).toBe(true);
    expect(all.some((e) => e.campaign_id === other)).toBe(true);
    const granted = all.find((e) => e.action === "role.granted");
    expect(granted).toMatchObject({ actor_name: "Sam Super", actor_email: "super@example.com", subject_name: "Moe Moderator" });
    const staffEntry = all.find((e) => e.action === "staff.removed");
    expect(staffEntry?.subject_name).toBe("Moe Moderator");
  });

  it("filters by category, campaign and person, and pages with a cursor", async () => {
    const staff = await feed(superAdmin, [null, "staff"]);
    expect(staff.length).toBeGreaterThan(0);
    expect(staff.every((e) => e.action.startsWith("staff."))).toBe(true);
    expect((await feed(superAdmin, [campaign])).every((e) => e.campaign_id === campaign)).toBe(true);
    const aboutMoe = await feed(superAdmin, [null, null, moderator]);
    expect(aboutMoe.map((e) => e.action)).toEqual(expect.arrayContaining(["role.granted", "role.revoked", "staff.assigned"]));

    const first = await feed(superAdmin, [null, null, null, null, null, null, 2]);
    expect(first).toHaveLength(2);
    const next = await feed(superAdmin, [null, null, null, null, first[1].created_at, first[1].id, 2]);
    expect(next[0].id).not.toBe(first[0].id);
    expect(next[0].id).not.toBe(first[1].id);
    expect(await rejects(feed(superAdmin, [null, "drop table"]))).toMatch(/Invalid action/);
  });

  it("limits campaign admins to their campaigns and hides emails; moderators and anon see nothing", async () => {
    const mine = await feed(admin);
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((e) => e.campaign_id === campaign)).toBe(true);
    expect(mine.every((e) => e.actor_email === null)).toBe(true);
    await asCommit(db, ctx(superAdmin), (tx) => tx.query(`select public.assign_campaign_staff($1, 'member@example.com', 'moderator')`, [campaign]));
    expect(await feed(member)).toEqual([]);
    expect(await rejects(as(db, { role: "anon" }, (tx) => tx.query(`select * from public.list_audit_logs()`)))).toMatch(/permission denied/);
  });
});
