import { beforeAll, describe, expect, it } from "vitest";
import { as, asCommit, createTestDb, createUser, makeSuperAdmin, rejects, type Db } from "./harness";

let db: Db;
let superAdmin: string;
let adminA: string; // campaign admin of campaign A
let modA: string; // moderator of campaign A
let adminB: string; // campaign admin of campaign B
let member: string; // regular signed-in user

const DAY = 24 * 60 * 60 * 1000;
const iso = (offsetDays: number) => new Date(Date.now() + offsetDays * DAY).toISOString();

const su = () => ({ role: "authenticated" as const, userId: superAdmin });
const userCtx = (id: string) => ({ role: "authenticated" as const, userId: id });

async function createCampaign(
  overrides: Record<string, unknown> = {},
  adminUserId?: string,
): Promise<string> {
  const payload = {
    title: "Mediterranean Moments",
    slug: `med-${Math.random().toString(36).slice(2, 8)}`,
    description: "Share the Mediterranean way of life.",
    topic: "Everyday moments with olive oil",
    start_date: iso(10),
    duration_weeks: 4,
    registration_opens_at: iso(1),
    registration_closes_at: iso(20),
    terms: "Be kind.",
    admin_user_id: adminUserId ?? null,
    ...overrides,
  };
  return asCommit(db, su(), async (tx) => {
    const res = await tx.query<{ id: string }>(`select public.create_campaign_with_weeks($1) as id`, [payload]);
    return res.rows[0].id;
  });
}

async function weeks(campaignId: string) {
  const res = await db.query<{ id: string; week_number: number; status: string; theme_title: string }>(
    `select id, week_number, status::text, theme_title from public.campaign_weeks where campaign_id = $1 order by week_number`,
    [campaignId],
  );
  return res.rows;
}

async function campaignRow(campaignId: string) {
  const res = await db.query<{ status: string; duration_weeks: number; start_date: string; end_date: string }>(
    `select status::text, duration_weeks, start_date, end_date from public.campaigns where id = $1`,
    [campaignId],
  );
  return res.rows[0];
}

let campaignA: string;
let campaignB: string;

beforeAll(async () => {
  db = await createTestDb();
  superAdmin = await createUser(db, { email: "super@example.com", fullName: "Sara Super" });
  adminA = await createUser(db, { email: "admin.a@example.com", fullName: "Ana Admin" });
  modA = await createUser(db, { email: "mod.a@example.com", fullName: "Marco Moderator" });
  adminB = await createUser(db, { email: "admin.b@example.com", fullName: "Bea Admin" });
  member = await createUser(db, { email: "member@example.com", fullName: "Mia Member" });
  await makeSuperAdmin(db, superAdmin);

  campaignA = await createCampaign({ title: "Campaign A", slug: "campaign-a" }, adminA);
  campaignB = await createCampaign({ title: "Campaign B", slug: "campaign-b" }, adminB);
  await asCommit(db, su(), (tx) =>
    tx.query(`select public.assign_campaign_staff($1, 'mod.a@example.com', 'moderator')`, [campaignA]),
  );
}, 120_000);

describe("creating campaigns", () => {
  it("generates the requested weeks with consecutive 7-day windows and derived dates", async () => {
    const w = await weeks(campaignA);
    expect(w.map((x) => x.week_number)).toEqual([1, 2, 3, 4]);
    expect(w.every((x) => x.status === "draft")).toBe(true);
    const c = await campaignRow(campaignA);
    expect(c.duration_weeks).toBe(4);
    expect(new Date(c.end_date).getTime() - new Date(c.start_date).getTime()).toBe(28 * DAY);
  });

  it("creates settings with safe voting defaults and assigns the campaign admin", async () => {
    const { rows } = await db.query<{ strategy: string; verification: string; role: string }>(
      `select s.voting_rules->>'strategy' as strategy, s.voter_verification as verification, ca.role::text as role
         from public.campaign_settings s join public.campaign_admins ca on ca.campaign_id = s.campaign_id
        where s.campaign_id = $1 and ca.user_id = $2`,
      [campaignA, adminA],
    );
    expect(rows[0]).toEqual({ strategy: "per_participant_per_week", verification: "device", role: "campaign_admin" });
  });

  it("only super admins can create campaigns", async () => {
    const msg = await rejects(
      as(db, userCtx(adminA), (tx) =>
        tx.query(`select public.create_campaign_with_weeks($1)`, [{ title: "x", slug: "x", topic: "x" }]),
      ),
    );
    expect(msg).toMatch(/Only super administrators/);
    const anon = await rejects(
      as(db, { role: "anon" }, (tx) => tx.query(`select public.create_campaign_with_weeks('{}'::jsonb)`)),
    );
    expect(anon).toMatch(/permission denied/);
  });

  it("explains duplicate slugs", async () => {
    const msg = await rejects(createCampaign({ slug: "campaign-a" }));
    expect(msg).toMatch(/already used by another campaign/);
  });

  it("rejects malformed slugs and registration closing after the campaign ends", async () => {
    expect(await rejects(createCampaign({ slug: "Bad Slug!" }))).toMatch(/campaigns_slug_check|check constraint/);
    expect(await rejects(createCampaign({ registration_closes_at: iso(60) }))).toMatch(/registration/);
  });
});

describe("visibility and campaign scoping", () => {
  it("draft campaigns are invisible to the public", async () => {
    const n = await as(db, { role: "anon" }, async (tx) =>
      (await tx.query(`select id from public.campaigns where id = $1`, [campaignA])).rows.length,
    );
    expect(n).toBe(0);
  });

  it("staff see their own campaigns only (admin of A cannot see draft B)", async () => {
    const seen = await as(db, userCtx(adminA), async (tx) =>
      (await tx.query<{ title: string }>(`select title from public.campaigns order by title`)).rows.map((r) => r.title),
    );
    expect(seen).toEqual(["Campaign A"]);
    const modSees = await as(db, userCtx(modA), async (tx) =>
      (await tx.query(`select id from public.campaign_weeks where campaign_id = $1`, [campaignA])).rows.length,
    );
    expect(modSees).toBe(4);
  });

  it("assigned staff count as staff; regular users don't", async () => {
    const result = await as(db, userCtx(adminA), async (tx) => {
      const a = (await tx.query<{ v: boolean }>(`select public.is_staff() as v`)).rows[0].v;
      return a;
    });
    const memberResult = await as(db, userCtx(member), async (tx) =>
      (await tx.query<{ v: boolean }>(`select public.is_staff() as v`)).rows[0].v,
    );
    expect(result).toBe(true);
    expect(memberResult).toBe(false);
  });

  it("campaign admins cannot edit another campaign; moderators cannot edit campaigns", async () => {
    expect(
      await rejects(as(db, userCtx(adminA), (tx) => tx.query(`select public.update_campaign($1, '{"title":"Hacked"}')`, [campaignB]))),
    ).toMatch(/not an administrator/);
    expect(
      await rejects(as(db, userCtx(modA), (tx) => tx.query(`select public.update_campaign($1, '{"title":"Hacked"}')`, [campaignA]))),
    ).toMatch(/not an administrator/);
  });

  it("nobody can write campaign tables directly", async () => {
    const msg = await rejects(
      as(db, userCtx(adminA), (tx) => tx.query(`update public.campaigns set title = 'x' where id = $1`, [campaignA])),
    );
    expect(msg).toMatch(/permission denied/);
  });

  it("only super admins assign staff, and the person must have signed in before", async () => {
    expect(
      await rejects(as(db, userCtx(adminA), (tx) => tx.query(`select public.assign_campaign_staff($1, 'member@example.com', 'moderator')`, [campaignA]))),
    ).toMatch(/Only super administrators/);
    expect(
      await rejects(as(db, su(), (tx) => tx.query(`select public.assign_campaign_staff($1, 'nobody@example.com', 'moderator')`, [campaignA]))),
    ).toMatch(/sign in once with Google/);
  });

  it("lists staff with names for the campaign's staff only", async () => {
    const names = await as(db, userCtx(modA), async (tx) =>
      (await tx.query<{ full_name: string }>(`select full_name from public.list_campaign_staff($1)`, [campaignA])).rows.map((r) => r.full_name),
    );
    expect(names.sort()).toEqual(["Ana Admin", "Marco Moderator"]);
    const outsider = await as(db, userCtx(adminB), async (tx) =>
      (await tx.query(`select * from public.list_campaign_staff($1)`, [campaignA])).rows.length,
    );
    expect(outsider).toBe(0);
  });
});

describe("publishing and the schedule", () => {
  it("publishing an already-running schedule fast-forwards to active and opens week 1", async () => {
    const live = await createCampaign(
      { slug: "live-now", start_date: iso(-1), registration_opens_at: iso(-2), registration_closes_at: iso(10) },
      adminA,
    );
    const status = await asCommit(db, userCtx(adminA), async (tx) =>
      (await tx.query<{ s: string }>(`select public.set_campaign_status($1, 'publish')::text as s`, [live])).rows[0].s,
    );
    expect(status).toBe("active");
    const w = await weeks(live);
    expect(w[0].status).toBe("open");
    expect(w.slice(1).every((x) => x.status === "scheduled")).toBe(true);

    // Everyone gets one "New campaign" notification and no duplicate "registration opened".
    const { rows } = await db.query<{ type: string; n: number }>(
      `select type, count(*)::int as n from public.notifications
        where data->>'campaign_id' = $1 group by type order by type`,
      [live],
    );
    expect(rows).toEqual([{ type: "campaign_published", n: 5 }]);

    // Public can now see it and its published weeks.
    const anonWeeks = await as(db, { role: "anon" }, async (tx) =>
      (await tx.query(`select id from public.campaign_weeks where campaign_id = $1`, [live])).rows.length,
    );
    expect(anonWeeks).toBe(4);
  });

  it("the scheduler is idempotent", async () => {
    await db.query(`select public.run_scheduler()`);
    const second = await db.query<{ n: number }>(`select public.run_scheduler() as n`);
    expect(second.rows[0].n).toBe(0);
  });

  it("a future campaign moves published → upcoming when registration opens", async () => {
    const soon = await createCampaign(
      { slug: "soon", start_date: iso(5), registration_opens_at: iso(-1), registration_closes_at: iso(10) },
      adminA,
    );
    const status = await asCommit(db, userCtx(adminA), async (tx) =>
      (await tx.query<{ s: string }>(`select public.set_campaign_status($1, 'publish')::text as s`, [soon])).rows[0].s,
    );
    expect(status).toBe("upcoming");
  });

  it("manual week actions move the timestamps and the status follows", async () => {
    const live = await createCampaign(
      { slug: "manual-week", start_date: iso(-1), registration_opens_at: iso(-2), registration_closes_at: iso(10) },
      adminA,
    );
    await asCommit(db, userCtx(adminA), (tx) => tx.query(`select public.set_campaign_status($1, 'publish')`, [live]));
    const [w1] = await weeks(live);
    const run = (action: string) =>
      asCommit(db, userCtx(adminA), async (tx) =>
        (await tx.query<{ s: string }>(`select public.set_week_status($1, $2)::text as s`, [w1.id, action])).rows[0].s,
      );
    expect(await run("close_submissions")).toBe("submissions_closed");
    expect(await run("open_voting")).toBe("voting");
    expect(await rejects(run("close_submissions"))).toMatch(/not open/);
    expect(await run("close_voting")).toBe("closed");
    expect(await rejects(as(db, userCtx(adminA), (tx) => tx.query(`select public.update_campaign_week($1, $2)`, [w1.id, { voting_closes_at: iso(3) }])))).toMatch(/has closed/);
  });

  it("pause stops week progress; resume restores the previous status", async () => {
    const live = await createCampaign(
      { slug: "pausable", start_date: iso(-1), registration_opens_at: iso(-2), registration_closes_at: iso(10) },
      adminA,
    );
    await asCommit(db, userCtx(adminA), (tx) => tx.query(`select public.set_campaign_status($1, 'publish')`, [live]));
    const paused = await asCommit(db, userCtx(adminA), async (tx) =>
      (await tx.query<{ s: string }>(`select public.set_campaign_status($1, 'pause')::text as s`, [live])).rows[0].s,
    );
    expect(paused).toBe("paused");
    const resumed = await asCommit(db, userCtx(adminA), async (tx) =>
      (await tx.query<{ s: string }>(`select public.set_campaign_status($1, 'resume')::text as s`, [live])).rows[0].s,
    );
    expect(resumed).toBe("active");
  });

  it("cancelling needs a reason; cancelled campaigns disappear from public view and can then be deleted", async () => {
    const c = await createCampaign({ slug: "to-cancel" }, adminA);
    await asCommit(db, userCtx(adminA), (tx) => tx.query(`select public.set_campaign_status($1, 'publish')`, [c]));
    expect(await rejects(as(db, userCtx(adminA), (tx) => tx.query(`select public.set_campaign_status($1, 'cancel')`, [c])))).toMatch(/reason is required/);
    await asCommit(db, userCtx(adminA), (tx) => tx.query(`select public.set_campaign_status($1, 'cancel', 'Sponsor withdrew')`, [c]));
    const visible = await as(db, { role: "anon" }, async (tx) =>
      (await tx.query(`select id from public.campaigns where id = $1`, [c])).rows.length,
    );
    expect(visible).toBe(0);
    expect(await rejects(as(db, userCtx(adminA), (tx) => tx.query(`select public.delete_campaign($1)`, [c])))).toMatch(/Only super administrators/);
    await asCommit(db, su(), (tx) => tx.query(`select public.delete_campaign($1)`, [c]));
    expect((await db.query(`select deleted_at from public.campaigns where id = $1 and deleted_at is not null`, [c])).rows.length).toBe(1);
  });

  it("active campaigns cannot be deleted", async () => {
    const live = await createCampaign(
      { slug: "undeletable", start_date: iso(-1), registration_opens_at: iso(-2), registration_closes_at: iso(10) },
    );
    await asCommit(db, su(), (tx) => tx.query(`select public.set_campaign_status($1, 'publish')`, [live]));
    expect(await rejects(as(db, su(), (tx) => tx.query(`select public.delete_campaign($1)`, [live])))).toMatch(/Cancel it first/);
  });
});

describe("editing weeks", () => {
  it("edits a single week without touching the others", async () => {
    const [w1, w2] = await weeks(campaignA);
    await asCommit(db, userCtx(adminA), (tx) =>
      tx.query(`select public.update_campaign_week($1, $2)`, [w2.id, { theme_title: "Breakfast rituals", max_images: 3 }]),
    );
    const after = await weeks(campaignA);
    expect(after[1].theme_title).toBe("Breakfast rituals");
    expect(after[0].theme_title).toBe(w1.theme_title);
  });

  it("rejects invalid windows with the database constraint", async () => {
    const [w1] = await weeks(campaignA);
    const msg = await rejects(
      as(db, userCtx(adminA), (tx) =>
        tx.query(`select public.update_campaign_week($1, $2)`, [w1.id, { submission_deadline: iso(-30) }]),
      ),
    );
    expect(msg).toMatch(/campaign_weeks_submission_chk/);
  });

  it("explains when shortening weeks would end the campaign before registration closes", async () => {
    // 2 weeks from day 10 → ends day 24; registration closes day 20.
    const c = await createCampaign({ slug: "short-campaign", duration_weeks: 2 }, adminA);
    const [, w2] = await weeks(c);
    const msg = await rejects(
      as(db, userCtx(adminA), (tx) =>
        tx.query(`select public.update_campaign_week($1, $2)`, [w2.id, {
          submission_deadline: iso(17.5), voting_opens_at: iso(17.5), voting_closes_at: iso(18), week_end: iso(18),
        }]),
      ),
    );
    expect(msg).toMatch(/before registration closes/);
  });

  it("reorders themes while keeping week numbers and dates in order", async () => {
    const before = await weeks(campaignA);
    const ids = before.map((w) => w.id);
    const reversed = [...ids].reverse();
    await asCommit(db, userCtx(adminA), (tx) => tx.query(`select public.reorder_campaign_weeks($1, $2)`, [campaignA, reversed]));
    const after = await weeks(campaignA);
    expect(after.map((w) => w.week_number)).toEqual([1, 2, 3, 4]);
    expect(after.map((w) => w.theme_title)).toEqual(before.map((w) => w.theme_title).reverse());
    // and back again
    await asCommit(db, userCtx(adminA), (tx) => tx.query(`select public.reorder_campaign_weeks($1, $2)`, [campaignA, ids]));
  });

  it("adds a week at the end and removes a future week with renumbering", async () => {
    const id = await asCommit(db, userCtx(adminA), async (tx) =>
      (await tx.query<{ id: string }>(`select public.add_campaign_week($1) as id`, [campaignA])).rows[0].id,
    );
    let w = await weeks(campaignA);
    expect(w).toHaveLength(5);
    expect((await campaignRow(campaignA)).duration_weeks).toBe(5);

    await asCommit(db, userCtx(adminA), (tx) => tx.query(`select public.delete_campaign_week($1)`, [w[1].id]));
    w = await weeks(campaignA);
    expect(w.map((x) => x.week_number)).toEqual([1, 2, 3, 4]);
    expect(w[3].id).toBe(id);
  });
});

describe("campaign settings", () => {
  it("moderators need explicit permission to change voting settings", async () => {
    const change = { voting_rules: { strategy: "once_per_week" } };
    expect(
      await rejects(as(db, userCtx(modA), (tx) => tx.query(`select public.update_campaign_settings($1, $2)`, [campaignA, change]))),
    ).toMatch(/permission to change voting/);

    await asCommit(db, su(), (tx) =>
      tx.query(`select public.assign_campaign_staff($1, 'mod.a@example.com', 'moderator', '{"can_edit_voting":true}')`, [campaignA]),
    );
    await asCommit(db, userCtx(modA), (tx) => tx.query(`select public.update_campaign_settings($1, $2)`, [campaignA, change]));
    // ...but still can't change non-voting settings.
    expect(
      await rejects(as(db, userCtx(modA), (tx) => tx.query(`select public.update_campaign_settings($1, '{"default_max_images":2}')`, [campaignA]))),
    ).toMatch(/not an administrator/);
  });

  it("validates voting rules", async () => {
    const msg = await rejects(
      as(db, userCtx(adminA), (tx) =>
        tx.query(`select public.update_campaign_settings($1, $2)`, [campaignA, { voting_rules: { strategy: "multiple" } }]),
      ),
    );
    expect(msg).toMatch(/voting_rules/);
  });

  it("locks voting settings after voting starts, except for super admins", async () => {
    await db.query(`update public.campaign_settings set rules_locked_at = now() where campaign_id = $1`, [campaignA]);
    expect(
      await rejects(as(db, userCtx(adminA), (tx) => tx.query(`select public.update_campaign_settings($1, '{"public_vote_totals":false}')`, [campaignA]))),
    ).toMatch(/locked/);
    await as(db, su(), (tx) => tx.query(`select public.update_campaign_settings($1, '{"public_vote_totals":false}')`, [campaignA]));
    // media defaults are not locked
    await as(db, userCtx(adminA), (tx) => tx.query(`select public.update_campaign_settings($1, '{"default_max_images":2}')`, [campaignA]));
  });
});

describe("campaign assets storage", () => {
  it("campaign admins can upload under their campaign folder only", async () => {
    await as(db, userCtx(adminA), (tx) =>
      tx.query(`insert into storage.objects (bucket_id, name) values ('campaign-assets', $1)`, [`${campaignA}/banner-x.webp`]),
    );
    const msg = await rejects(
      as(db, userCtx(adminA), (tx) =>
        tx.query(`insert into storage.objects (bucket_id, name) values ('campaign-assets', $1)`, [`${campaignB}/banner-x.webp`]),
      ),
    );
    expect(msg).toMatch(/row-level security/);
    const junk = await rejects(
      as(db, userCtx(member), (tx) =>
        tx.query(`insert into storage.objects (bucket_id, name) values ('campaign-assets', 'not-a-uuid/x.webp')`),
      ),
    );
    expect(junk).toMatch(/row-level security/);
  });
});
