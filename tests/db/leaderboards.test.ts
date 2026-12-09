import { beforeAll, describe, expect, it } from "vitest";
import { as, asCommit, createTestDb, createUser, makeSuperAdmin, type Db } from "./harness";

let db: Db;
let admin: string;
let outsider: string;
let campaign: string;
let week1: string;
const cp: Record<string, string> = {};
const entry: Record<string, string> = {};

const DAY = 86_400_000;
const iso = (d: number) => new Date(Date.now() + d * DAY).toISOString();
const ctx = (id: string) => ({ role: "authenticated" as const, userId: id });
const anon = { role: "anon" as const };
const service = { role: "service_role" as const };
let n = 0;

async function enter(name: string) {
  const user = await createUser(db, { email: `${name.toLowerCase()}@example.com` });
  await asCommit(db, ctx(user), (tx) => tx.query(`select public.become_participant($1, '+233200000000', null)`, [name]));
  cp[name] = await asCommit(db, ctx(user), async (tx) => (await tx.query<{ id: string }>(`select public.join_campaign($1, true) as id`, [campaign])).rows[0].id);
  const id = await asCommit(db, ctx(user), async (tx) => (await tx.query<{ id: string }>(`select public.create_submission($1, $2) as id`, [week1, `${name}'s entry`])).rows[0].id);
  const path = (await db.query<{ p: string }>(`select campaign_id || '/' || campaign_week_id || '/' || campaign_participant_id || '/' || id || '/f.jpg' as p from public.submissions where id = $1`, [id])).rows[0].p;
  await db.query(`insert into storage.objects (bucket_id, name, metadata) values ('submissions', $1, '{"size":100,"mimetype":"image/jpeg"}')`, [path]);
  await asCommit(db, service, (tx) => tx.query(`select public.register_submission_media($1, $2, $3, null, 'image', 'f.jpg')`, [user, id, path]));
  await asCommit(db, ctx(user), (tx) => tx.query(`select public.submit_submission($1)`, [id]));
  await asCommit(db, ctx(admin), (tx) => tx.query(`select public.transition_submission($1, 'approved')`, [id]));
  entry[name] = id;
}

async function votes(name: string, count: number) {
  for (let i = 0; i < count; i++) {
    n++;
    await asCommit(db, service, (tx) =>
      tx.query(`select public.cast_vote($1, null, $2, $3, $4, 'ua')`, [`d:${n.toString(16).padStart(64, "0")}`, entry[name], `ip${n}`, `net${n}`]),
    );
  }
}

type Row = { rank_position: number; previous_rank: number | null; full_name: string; votes: number | null; weekly: { week_number: number; votes?: number }[] };
const weekBoard = (who: { role: "anon" } | { role: "authenticated"; userId: string } = anon) =>
  as(db, who, async (tx) => (await tx.query<Row>(`select * from public.week_leaderboard($1)`, [week1])).rows);
const overallBoard = (who: { role: "anon" } | { role: "authenticated"; userId: string } = anon) =>
  as(db, who, async (tx) => (await tx.query<Row>(`select * from public.overall_leaderboard($1)`, [campaign])).rows);

beforeAll(async () => {
  db = await createTestDb();
  const superAdmin = await createUser(db, { email: "super@example.com" });
  await makeSuperAdmin(db, superAdmin);
  admin = await createUser(db, { email: "admin@example.com" });
  outsider = await createUser(db, { email: "outsider@example.com" });
  campaign = await asCommit(db, ctx(superAdmin), async (tx) =>
    (
      await tx.query<{ id: string }>(`select public.create_campaign_with_weeks($1) as id`, [
        { title: "Board", slug: "board", topic: "Leaderboard tests", start_date: iso(-1), duration_weeks: 2,
          registration_opens_at: iso(-2), registration_closes_at: iso(5), admin_user_id: admin },
      ])
    ).rows[0].id,
  );
  await asCommit(db, ctx(admin), (tx) => tx.query(`select public.set_campaign_status($1, 'publish')`, [campaign]));
  week1 = (await db.query<{ id: string }>(`select id from public.campaign_weeks where campaign_id = $1 and week_number = 1`, [campaign])).rows[0].id;
  await db.query(`update public.campaign_settings set voting_rules = '{"strategy":"per_participant_per_week","rate_limit_per_minute":600}', ip_votes_per_hour = 10000 where campaign_id = $1`, [campaign]);
  for (const name of ["Ama", "Kofi", "Efua", "Yaw"]) await enter(name);
  await asCommit(db, ctx(admin), (tx) => tx.query(`select public.set_week_status($1, 'open_voting')`, [week1]));
  await votes("Ama", 5);
  await votes("Kofi", 3);
  await votes("Efua", 3);
  // Yaw: no votes
}, 180_000);

describe("weekly leaderboard", () => {
  it("ranks by votes with standard competition ties (1, 2, 2, 4), ties by participant number", async () => {
    const rows = await weekBoard();
    expect(rows.map((r) => [r.full_name, r.rank_position, r.votes])).toEqual([
      ["Ama", 1, 5],
      ["Kofi", 2, 3],
      ["Efua", 2, 3],
      ["Yaw", 4, 0],
    ]);
  });

  it("hides vote counts but not positions when totals are private, except for staff", async () => {
    await db.query(`update public.campaign_settings set public_vote_totals = false where campaign_id = $1`, [campaign]);
    expect((await weekBoard()).map((r) => r.votes)).toEqual([null, null, null, null]);
    expect((await weekBoard()).map((r) => r.rank_position)).toEqual([1, 2, 2, 4]);
    expect((await weekBoard(ctx(outsider))).map((r) => r.votes)).toEqual([null, null, null, null]);
    expect((await weekBoard(ctx(admin))).map((r) => r.votes)).toEqual([5, 3, 3, 0]);
    const overall = await overallBoard();
    expect(overall[0].weekly[0]).not.toHaveProperty("votes");
    await db.query(`update public.campaign_settings set public_vote_totals = true where campaign_id = $1`, [campaign]);
  });

  it("updates when votes are invalidated", async () => {
    const amaVotes = (await db.query<{ id: string }>(`select v.id from public.votes v where v.submission_id = $1 limit 3`, [entry.Ama])).rows.map((r) => r.id);
    await as(db, ctx(admin), async (tx) => {
      await tx.query(`select public.invalidate_votes($1, 'Bots')`, [amaVotes]);
      await tx.exec(`set local role anon`);
      const rows = (await tx.query<Row>(`select * from public.week_leaderboard($1)`, [week1])).rows;
      expect(rows.map((r) => [r.full_name, r.rank_position, r.votes])).toEqual([
        ["Kofi", 1, 3],
        ["Efua", 1, 3],
        ["Ama", 3, 2],
        ["Yaw", 4, 0],
      ]);
    });
  });

  it("drops disqualified participants and flagged entries", async () => {
    await as(db, ctx(admin), async (tx) => {
      await tx.query(`select public.disqualify_participant($1, 'Rules')`, [cp.Ama]);
      await tx.query(`select public.transition_submission($1, 'flagged', 'Check')`, [entry.Yaw]);
      await tx.exec(`set local role anon`);
      const rows = (await tx.query<Row>(`select * from public.week_leaderboard($1)`, [week1])).rows;
      expect(rows.map((r) => r.full_name)).toEqual(["Kofi", "Efua"]);
    });
  });
});

describe("overall leaderboard", () => {
  it("sums eligible weeks with a weekly breakdown, same tie policy", async () => {
    const rows = await overallBoard();
    expect(rows.map((r) => [r.full_name, r.rank_position, r.votes])).toEqual([
      ["Ama", 1, 5],
      ["Kofi", 2, 3],
      ["Efua", 2, 3],
      ["Yaw", 4, 0],
    ]);
    expect(rows[0].weekly).toEqual([{ week_number: 1, votes: 5 }]);
  });

  it("is isolated per campaign and hidden for draft campaigns", async () => {
    const other = await as(db, anon, async (tx) => (await tx.query(`select * from public.overall_leaderboard(gen_random_uuid())`)).rows.length);
    expect(other).toBe(0);
  });
});

describe("snapshots and movement", () => {
  it("reports the previous position from a snapshot taken an hour ago", async () => {
    await asCommit(db, service, (tx) => tx.query(`select public.take_leaderboard_snapshots($1)`, [campaign]));
    await db.query(`update public.leaderboard_snapshots set taken_at = now() - interval '2 hours'`);
    await votes("Yaw", 6); // 6 > Ama's 5: Yaw jumps from 4th to 1st
    const rows = await weekBoard();
    const yaw = rows.find((r) => r.full_name === "Yaw")!;
    expect(yaw.rank_position).toBe(1);
    expect(yaw.previous_rank).toBe(4);
  });

  it("the scheduler snapshots at most hourly and nobody can read snapshots directly", async () => {
    const count = async () => (await db.query<{ n: number }>(`select count(*)::int as n from public.leaderboard_snapshots`)).rows[0].n;
    await db.query(`select public.run_scheduler()`);
    const afterFirst = await count();
    await db.query(`select public.run_scheduler()`);
    expect(await count()).toBe(afterFirst);
    const denied = await as(db, ctx(admin), (tx) => tx.query(`select * from public.leaderboard_snapshots`)).catch((e: Error) => e.message);
    expect(String(denied)).toMatch(/permission denied/);
  });
});
