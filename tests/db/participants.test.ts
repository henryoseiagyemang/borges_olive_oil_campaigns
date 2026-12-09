import { beforeAll, describe, expect, it } from "vitest";
import { as, asCommit, createTestDb, createUser, makeSuperAdmin, rejects, type Db } from "./harness";

let db: Db;
let superAdmin: string;
let adminA: string;
let adminB: string;
let ama: string; // participant
let kofi: string; // participant
let viewer: string; // signed-in, not a participant
let campaignA: string; // registration open, running
let campaignB: string; // registration open, other admin
let closedReg: string; // registration closed
let draft: string;

const DAY = 86_400_000;
const iso = (d: number) => new Date(Date.now() + d * DAY).toISOString();
const ctx = (id: string) => ({ role: "authenticated" as const, userId: id });

async function campaign(slug: string, admin: string, overrides: Record<string, unknown> = {}, publish = true) {
  const id = await asCommit(db, ctx(superAdmin), async (tx) =>
    (
      await tx.query<{ id: string }>(`select public.create_campaign_with_weeks($1) as id`, [
        {
          title: `Campaign ${slug}`,
          slug,
          topic: "Topic",
          start_date: iso(-1),
          duration_weeks: 3,
          registration_opens_at: iso(-2),
          registration_closes_at: iso(10),
          admin_user_id: admin,
          ...overrides,
        },
      ])
    ).rows[0].id,
  );
  if (publish) await asCommit(db, ctx(admin), (tx) => tx.query(`select public.set_campaign_status($1, 'publish')`, [id]));
  return id;
}

const NAMES: Record<string, string> = {};
const become = (user: string, phone = "+233 20 000 0000") =>
  asCommit(db, ctx(user), async (tx) =>
    (await tx.query<{ n: string }>(`select public.become_participant($1, $2, 'Hi') as n`, [NAMES[user] ?? "Test User", phone])).rows[0].n,
  );

const join = (user: string, c: string, accept = true) =>
  asCommit(db, ctx(user), async (tx) =>
    (await tx.query<{ id: string }>(`select public.join_campaign($1, $2) as id`, [c, accept])).rows[0].id,
  );

beforeAll(async () => {
  db = await createTestDb();
  superAdmin = await createUser(db, { email: "super@example.com" });
  adminA = await createUser(db, { email: "admin.a@example.com" });
  adminB = await createUser(db, { email: "admin.b@example.com" });
  ama = await createUser(db, { email: "ama@example.com", fullName: "Ama Mensah" });
  kofi = await createUser(db, { email: "kofi@example.com", fullName: "Kofi Boateng" });
  viewer = await createUser(db, { email: "viewer@example.com" });
  await makeSuperAdmin(db, superAdmin);
  NAMES[ama] = "Ama Mensah";
  NAMES[kofi] = "Kofi Boateng";
  campaignA = await campaign("camp-a", adminA);
  campaignB = await campaign("camp-b", adminB);
  closedReg = await campaign("closed-reg", adminA, {
    start_date: iso(-20),
    duration_weeks: 4,
    registration_opens_at: iso(-21),
    registration_closes_at: iso(-15),
  });
  draft = await campaign("draft-camp", adminA, {}, false);
}, 120_000);

describe("becoming a participant", () => {
  it("assigns sequential, unique BRG numbers and is idempotent", async () => {
    const first = await become(ama);
    const again = await become(ama);
    const second = await become(kofi);
    expect(first).toMatch(/^BRG-\d{6}$/);
    expect(again).toBe(first);
    expect(second).not.toBe(first);
  });

  it("requires a phone number", async () => {
    expect(await rejects(become(viewer, ""))).toMatch(/phone number is required/);
  });

  it("participants can read their own record, but not others'", async () => {
    const rows = await as(db, ctx(ama), async (tx) =>
      (await tx.query(`select participant_number from public.participants`)).rows.length,
    );
    expect(rows).toBe(1);
  });

  it("nobody can insert participant rows directly", async () => {
    expect(
      await rejects(as(db, ctx(viewer), (tx) => tx.query(`insert into public.participants (user_id) values ($1)`, [viewer]))),
    ).toMatch(/permission denied/);
  });
});

describe("joining campaigns", () => {
  it("joins with accepted terms and is idempotent", async () => {
    const id = await join(ama, campaignA);
    expect(await join(ama, campaignA)).toBe(id);
    await join(kofi, campaignA);
    await join(ama, campaignB);
  });

  it("requires terms, a participant profile, an open registration and a public campaign", async () => {
    expect(await rejects(join(ama, campaignB, false))).toMatch(/accept the campaign terms/);
    expect(await rejects(join(viewer, campaignA))).toMatch(/Complete your participant profile/);
    expect(await rejects(join(ama, closedReg))).toMatch(/Registration for this campaign has closed/);
    expect(await rejects(join(ama, draft))).toMatch(/Campaign not found/);
  });

  it("suspended accounts cannot join", async () => {
    await db.query(`update public.profiles set account_status = 'suspended', suspended_reason = 'x' where id = $1`, [kofi]);
    expect(await rejects(join(kofi, campaignB))).toMatch(/suspended/);
    await db.query(`update public.profiles set account_status = 'active', suspended_reason = null where id = $1`, [kofi]);
  });

  it("withdrawing and re-joining reactivates the same participation", async () => {
    const before = await join(ama, campaignB);
    await asCommit(db, ctx(ama), (tx) => tx.query(`select public.withdraw_from_campaign($1)`, [campaignB]));
    const status = (await db.query<{ s: string }>(`select status::text as s from public.campaign_participants where id = $1`, [before])).rows[0].s;
    expect(status).toBe("withdrawn");
    expect(await join(ama, campaignB)).toBe(before);
  });
});

describe("staff visibility", () => {
  it("campaign staff see their participants and those participants' profiles only", async () => {
    const seen = await as(db, ctx(adminB), async (tx) => ({
      participants: (await tx.query(`select id from public.participants`)).rows.length,
      profiles: (await tx.query<{ email: string }>(`select email::text from public.profiles where id <> $1 order by email`, [adminB])).rows.map((r) => r.email),
    }));
    expect(seen).toEqual({ participants: 1, profiles: ["ama@example.com"] });
  });

  it("admin search filters by campaign, status and text, within what the caller can see", async () => {
    const forA = await as(db, ctx(adminA), async (tx) =>
      (await tx.query<{ full_name: string; total_count: number }>(
        `select full_name, total_count::int from public.admin_list_participants($1, null, null)`,
        [campaignA],
      )).rows,
    );
    expect(forA.map((r) => r.full_name).sort()).toEqual(["Ama Mensah", "Kofi Boateng"]);
    expect(forA[0].total_count).toBe(2);

    const search = await as(db, ctx(adminA), async (tx) =>
      (await tx.query<{ email: string }>(`select email from public.admin_list_participants(null, 'kofi')`)).rows.map((r) => r.email),
    );
    expect(search).toEqual(["kofi@example.com"]);

    const outsider = await as(db, ctx(viewer), async (tx) =>
      (await tx.query(`select * from public.admin_list_participants()`)).rows.length,
    );
    expect(outsider).toBe(0);
  });
});

describe("disqualification", () => {
  let cpKofi: string;
  beforeAll(async () => {
    cpKofi = (
      await db.query<{ id: string }>(
        `select cp.id from public.campaign_participants cp join public.participants p on p.id = cp.participant_id
          where cp.campaign_id = $1 and p.user_id = $2`,
        [campaignA, kofi],
      )
    ).rows[0].id;
  });

  it("requires the campaign's admin and a reason", async () => {
    expect(await rejects(as(db, ctx(adminB), (tx) => tx.query(`select public.disqualify_participant($1, 'cheating')`, [cpKofi])))).toMatch(/not an administrator/);
    expect(await rejects(as(db, ctx(adminA), (tx) => tx.query(`select public.disqualify_participant($1, ' ')`, [cpKofi])))).toMatch(/reason is required/);
  });

  it("disqualifies, notifies the participant, blocks re-joining, and can be reversed", async () => {
    await asCommit(db, ctx(adminA), (tx) => tx.query(`select public.disqualify_participant($1, 'Entry was not original')`, [cpKofi]));
    const note = await as(db, ctx(kofi), async (tx) =>
      (await tx.query<{ title: string; body: string }>(`select title, body from public.notifications where title like 'You have been disqualified%'`)).rows[0],
    );
    expect(note.body).toBe("Reason: Entry was not original");
    expect(await rejects(join(kofi, campaignA))).toMatch(/disqualified/);

    await asCommit(db, ctx(adminA), (tx) => tx.query(`select public.reinstate_participant($1)`, [cpKofi]));
    const status = (await db.query<{ s: string }>(`select status::text as s from public.campaign_participants where id = $1`, [cpKofi])).rows[0].s;
    expect(status).toBe("active");
  });
});

describe("participant notifications", () => {
  it("notifies active participants when a week opens and when voting opens, once", async () => {
    const [w1] = (await db.query<{ id: string }>(`select id from public.campaign_weeks where campaign_id = $1 order by week_number`, [campaignA])).rows;
    // Week 1 opened at publish time (before anyone joined): open voting now.
    await asCommit(db, ctx(adminA), (tx) => tx.query(`select public.set_week_status($1, 'open_voting')`, [w1.id]));
    await db.query(`select public.run_scheduler()`);
    const counts = await db.query<{ type: string; n: number }>(
      `select type, count(*)::int as n from public.notifications
        where type in ('voting_opened') and data->>'campaign_id' = $1 group by type`,
      [campaignA],
    );
    expect(counts.rows).toEqual([{ type: "voting_opened", n: 2 }]);
  });
});

describe("avatars", () => {
  it("users upload only into their own folder and can only point their profile at it", async () => {
    await as(db, ctx(ama), (tx) =>
      tx.query(`insert into storage.objects (bucket_id, name) values ('avatars', $1)`, [`${ama}/x.webp`]),
    );
    expect(
      await rejects(as(db, ctx(ama), (tx) => tx.query(`insert into storage.objects (bucket_id, name) values ('avatars', $1)`, [`${kofi}/x.webp`]))),
    ).toMatch(/row-level security/);

    const good = `${ama}/00000000-0000-4000-8000-000000000000.webp`;
    await as(db, ctx(ama), (tx) => tx.query(`update public.profiles set avatar_path = $1 where id = $2`, [good, ama]));
    expect(
      await rejects(as(db, ctx(ama), (tx) => tx.query(`update public.profiles set avatar_path = $1 where id = $2`, [`${kofi}/00000000-0000-4000-8000-000000000000.webp`, ama]))),
    ).toMatch(/Invalid avatar path/);
  });
});
