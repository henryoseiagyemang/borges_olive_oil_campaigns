import { beforeAll, describe, expect, it } from "vitest";
import { as, asCommit, createTestDb, createUser, makeSuperAdmin, rejects, type Db } from "./harness";

let db: Db;
let superAdmin: string;
let admin: string;
let moderator: string;
let otherAdmin: string;
let campaign: string;
let other: string;
let week1: string;

const DAY = 86_400_000;
const iso = (d: number) => new Date(Date.now() + d * DAY).toISOString();
const ctx = (id: string) => ({ role: "authenticated" as const, userId: id });
const service = { role: "service_role" as const };
let n = 0;

async function makeCampaign(slug: string, adminId: string) {
  const id = await asCommit(db, ctx(superAdmin), async (tx) =>
    (
      await tx.query<{ id: string }>(`select public.create_campaign_with_weeks($1) as id`, [
        { title: slug, slug, topic: "Analytics tests", start_date: iso(-1), duration_weeks: 2,
          registration_opens_at: iso(-2), registration_closes_at: iso(5), admin_user_id: adminId },
      ])
    ).rows[0].id,
  );
  await asCommit(db, ctx(adminId), (tx) => tx.query(`select public.set_campaign_status($1, 'publish')`, [id]));
  return id;
}

async function enter(name: string, approve: boolean, votes = 0) {
  const user = await createUser(db, { email: `${name.toLowerCase()}@example.com` });
  await asCommit(db, ctx(user), (tx) => tx.query(`select public.become_participant($1, '+233200000000', null)`, [name]));
  await asCommit(db, ctx(user), (tx) => tx.query(`select public.join_campaign($1, true)`, [campaign]));
  const id = await asCommit(db, ctx(user), async (tx) => (await tx.query<{ id: string }>(`select public.create_submission($1, $2) as id`, [week1, `${name} entry`])).rows[0].id);
  const path = (await db.query<{ p: string }>(`select campaign_id || '/' || campaign_week_id || '/' || campaign_participant_id || '/' || id || '/f.jpg' as p from public.submissions where id = $1`, [id])).rows[0].p;
  await db.query(`insert into storage.objects (bucket_id, name, metadata) values ('submissions', $1, '{"size":1000,"mimetype":"image/jpeg"}')`, [path]);
  await asCommit(db, service, (tx) => tx.query(`select public.register_submission_media($1, $2, $3, null, 'image', 'f.jpg')`, [user, id, path]));
  await asCommit(db, ctx(user), (tx) => tx.query(`select public.submit_submission($1)`, [id]));
  if (approve) await asCommit(db, ctx(admin), (tx) => tx.query(`select public.transition_submission($1, 'approved')`, [id]));
  return { id, votes };
}

beforeAll(async () => {
  db = await createTestDb();
  superAdmin = await createUser(db, { email: "super@example.com" });
  await makeSuperAdmin(db, superAdmin);
  admin = await createUser(db, { email: "admin@example.com" });
  moderator = await createUser(db, { email: "mod@example.com" });
  otherAdmin = await createUser(db, { email: "other@example.com" });
  campaign = await makeCampaign("analytics", admin);
  other = await makeCampaign("other", otherAdmin);
  await asCommit(db, ctx(superAdmin), (tx) => tx.query(`select public.assign_campaign_staff($1, 'mod@example.com', 'moderator')`, [campaign]));
  week1 = (await db.query<{ id: string }>(`select id from public.campaign_weeks where campaign_id = $1 and week_number = 1`, [campaign])).rows[0].id;
  await db.query(`update public.campaign_settings set voting_rules = '{"strategy":"per_participant_per_week","rate_limit_per_minute":600}', ip_votes_per_hour = 10000 where campaign_id = $1`, [campaign]);
  const ama = await enter("Ama", true);
  await enter("Kofi", true);
  await enter("Efua", false);
  await asCommit(db, ctx(admin), (tx) => tx.query(`select public.set_week_status($1, 'open_voting')`, [week1]));
  for (let i = 0; i < 3; i++) {
    n++;
    await asCommit(db, service, (tx) => tx.query(`select public.cast_vote($1, null, $2, $3, $4, 'ua')`, [`d:${n.toString(16).padStart(64, "0")}`, ama.id, `ip${n}`, `net${n}`]));
  }
}, 180_000);

describe("dashboard statistics", () => {
  it("counts the caller's campaigns only", async () => {
    const stats = await as(db, ctx(admin), async (tx) => (await tx.query<{ s: Record<string, number> }>(`select public.dashboard_stats() as s`)).rows[0].s);
    expect(stats).toMatchObject({ campaigns: 1, active_campaigns: 1, participants: 3, submissions: 3, approved: 2, pending: 1, votes: 3, voters: 3, media_files: 3 });
    const all = await as(db, ctx(superAdmin), async (tx) => (await tx.query<{ s: Record<string, number> }>(`select public.dashboard_stats() as s`)).rows[0].s);
    expect(all.campaigns).toBe(2);
    const outsider = await as(db, ctx(otherAdmin), async (tx) => (await tx.query<{ s: Record<string, number> }>(`select public.dashboard_stats($1) as s`, [campaign])).rows[0].s);
    expect(outsider).toMatchObject({ campaigns: 0, votes: 0 });
  });

  it("breaks down weeks and daily activity", async () => {
    const weeks = await as(db, ctx(moderator), async (tx) => (await tx.query<{ week_number: number; entries: string; approved: string; votes: string }>(`select * from public.weekly_breakdown($1)`, [campaign])).rows);
    expect(weeks[0]).toMatchObject({ week_number: 1 });
    expect([Number(weeks[0].entries), Number(weeks[0].approved), Number(weeks[0].votes)]).toEqual([3, 2, 3]);
    const series = await as(db, ctx(admin), async (tx) => (await tx.query<{ joins: string; submissions: string; votes: string }>(`select * from public.activity_series($1, 7)`, [campaign])).rows);
    expect(series).toHaveLength(7);
    const today = series[series.length - 1];
    expect([Number(today.joins), Number(today.submissions), Number(today.votes)]).toEqual([3, 3, 3]);
  });

  it("reports engagement", async () => {
    const e = await as(db, ctx(admin), async (tx) => (await tx.query<{ e: Record<string, number> }>(`select public.engagement_stats($1) as e`, [campaign])).rows[0].e);
    expect(e).toMatchObject({ participants: 3, with_entry: 3 });
    const outsider = await as(db, ctx(otherAdmin), async (tx) => (await tx.query<{ e: unknown }>(`select public.engagement_stats($1) as e`, [campaign])).rows[0].e);
    expect(outsider).toBeNull();
  });
});

describe("report datasets", () => {
  it("give campaign admins full rows, including contact details", async () => {
    const people = await as(db, ctx(admin), async (tx) => (await tx.query<{ full_name: string; email: string; valid_votes: string }>(`select * from public.report_participants($1)`, [campaign])).rows);
    expect(people.map((p) => p.full_name)).toEqual(["Ama", "Kofi", "Efua"]);
    expect(people[0].email).toBe("ama@example.com");
    expect(Number(people[0].valid_votes)).toBe(3);
    const overall = await as(db, ctx(admin), async (tx) => (await tx.query<{ full_name: string; rank_position: number }>(`select * from public.report_overall($1)`, [campaign])).rows);
    expect(overall[0]).toMatchObject({ full_name: "Ama", rank_position: 1 });
    const weekly = await as(db, ctx(admin), async (tx) => (await tx.query(`select * from public.report_weekly_votes($1)`, [campaign])).rows);
    expect(weekly).toHaveLength(2);
    const subs = await as(db, ctx(admin), async (tx) => (await tx.query(`select * from public.report_submissions($1)`, [campaign])).rows);
    expect(subs).toHaveLength(3);
  });

  it("return nothing to moderators or other campaigns' admins, and exports are audited", async () => {
    for (const u of [moderator, otherAdmin]) {
      const rows = await as(db, ctx(u), async (tx) => (await tx.query(`select * from public.report_participants($1)`, [campaign])).rows.length);
      expect(rows).toBe(0);
    }
    expect(await rejects(as(db, ctx(moderator), (tx) => tx.query(`select public.log_report_export($1, 'participants', 'csv', 3)`, [campaign])))).toMatch(/Only campaign administrators/);
    await asCommit(db, ctx(admin), (tx) => tx.query(`select public.log_report_export($1, 'participants', 'csv', 3)`, [campaign]));
    const audit = (await db.query<{ n: number }>(`select count(*)::int as n from public.audit_logs where action = 'report.exported' and campaign_id = $1`, [campaign])).rows[0].n;
    expect(audit).toBe(1);
    expect(other).toBeTruthy();
  });

  it("anonymous users can't call analytics", async () => {
    expect(await rejects(as(db, { role: "anon" }, (tx) => tx.query(`select public.dashboard_stats()`)))).toMatch(/permission denied/);
  });
});
