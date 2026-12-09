import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { as, asCommit, createTestDb, createUser, makeSuperAdmin, rejects, type Db } from "./harness";

let db: Db;
let superAdmin: string;
let admin: string;
let otherAdmin: string;
let ama: string; // participant with an approved entry
let kofi: string; // participant with an approved entry
let campaign: string;
let week1: string;
let amaEntry: string;
let kofiEntry: string;
let cpAma: string;

const DAY = 86_400_000;
const iso = (d: number) => new Date(Date.now() + d * DAY).toISOString();
const ctx = (id: string) => ({ role: "authenticated" as const, userId: id });
const service = { role: "service_role" as const };

let deviceCounter = 0;
const device = () => `d:${(++deviceCounter).toString(16).padStart(64, "0")}`;

type VoteResult = { ok: boolean; code: string; vote_id?: string; votes?: number | null };
async function vote(
  submission: string,
  opts: { key?: string; user?: string | null; ip?: string | null; net?: string | null; ua?: string } = {},
): Promise<VoteResult> {
  return asCommit(db, service, async (tx) =>
    (
      await tx.query<{ r: VoteResult }>(`select public.cast_vote($1, $2, $3, $4, $5, $6) as r`, [
        opts.key ?? device(),
        opts.user ?? null,
        submission,
        opts.ip === undefined ? `ip-${deviceCounter}` : opts.ip,
        opts.net === undefined ? `net-${deviceCounter}` : opts.net,
        opts.ua ?? "ua",
      ])
    ).rows[0].r,
  );
}

const tally = async (cp: string) =>
  (await db.query<{ n: number }>(`select coalesce(sum(valid_votes), 0)::int as n from public.participant_week_tallies where campaign_participant_id = $1`, [cp])).rows[0].n;

async function setRules(rules: object, extra: Record<string, unknown> = {}) {
  await db.query(`update public.campaign_settings set voting_rules = $2, rules_locked_at = null where campaign_id = $1`, [campaign, rules]);
  for (const [k, v] of Object.entries(extra)) {
    await db.query(`update public.campaign_settings set ${k} = $2 where campaign_id = $1`, [campaign, v]);
  }
}

async function enter(user: string, name: string) {
  await asCommit(db, ctx(user), (tx) => tx.query(`select public.become_participant($1, '+233200000000', null)`, [name]));
  const cp = await asCommit(db, ctx(user), async (tx) => (await tx.query<{ id: string }>(`select public.join_campaign($1, true) as id`, [campaign])).rows[0].id);
  const id = await asCommit(db, ctx(user), async (tx) => (await tx.query<{ id: string }>(`select public.create_submission($1, 'Entry') as id`, [week1])).rows[0].id);
  const path = (await db.query<{ p: string }>(`select campaign_id || '/' || campaign_week_id || '/' || campaign_participant_id || '/' || id || '/f.jpg' as p from public.submissions where id = $1`, [id])).rows[0].p;
  await db.query(`insert into storage.objects (bucket_id, name, metadata) values ('submissions', $1, '{"size":100,"mimetype":"image/jpeg"}')`, [path]);
  await asCommit(db, service, (tx) => tx.query(`select public.register_submission_media($1, $2, $3, null, 'image', 'f.jpg')`, [user, id, path]));
  await asCommit(db, ctx(user), (tx) => tx.query(`select public.submit_submission($1)`, [id]));
  await asCommit(db, ctx(admin), (tx) => tx.query(`select public.transition_submission($1, 'approved')`, [id]));
  return { cp, id };
}

beforeAll(async () => {
  db = await createTestDb();
  superAdmin = await createUser(db, { email: "super@example.com" });
  admin = await createUser(db, { email: "admin@example.com" });
  otherAdmin = await createUser(db, { email: "other@example.com" });
  ama = await createUser(db, { email: "ama@example.com" });
  kofi = await createUser(db, { email: "kofi@example.com" });
  await makeSuperAdmin(db, superAdmin);
  campaign = await asCommit(db, ctx(superAdmin), async (tx) =>
    (
      await tx.query<{ id: string }>(`select public.create_campaign_with_weeks($1) as id`, [
        { title: "Votes", slug: "votes", topic: "Voting tests", start_date: iso(-1), duration_weeks: 2,
          registration_opens_at: iso(-2), registration_closes_at: iso(5), admin_user_id: admin },
      ])
    ).rows[0].id,
  );
  await asCommit(db, ctx(admin), (tx) => tx.query(`select public.set_campaign_status($1, 'publish')`, [campaign]));
  week1 = (await db.query<{ id: string }>(`select id from public.campaign_weeks where campaign_id = $1 and week_number = 1`, [campaign])).rows[0].id;
  ({ cp: cpAma, id: amaEntry } = await enter(ama, "Ama Mensah"));
  ({ id: kofiEntry } = await enter(kofi, "Kofi Boateng"));
  // Entries are in; open voting for week 1.
  await asCommit(db, ctx(admin), (tx) => tx.query(`select public.set_week_status($1, 'open_voting')`, [week1]));
}, 180_000);

beforeEach(async () => {
  await setRules({ strategy: "per_participant_per_week", rate_limit_per_minute: 600 }, { ip_votes_per_hour: 10000, ip_votes_per_participant_week: 1000, participants_can_vote: true });
  await db.query(`delete from public.rate_limit_hits`);
});

describe("cast_vote basics", () => {
  it("records a valid vote, updates the tally and locks the rules", async () => {
    const before = await tally(cpAma);
    const r = await vote(amaEntry);
    expect(r).toMatchObject({ ok: true, code: "ok" });
    expect(r.votes).toBe(before + 1);
    expect(await tally(cpAma)).toBe(before + 1);
    const locked = (await db.query<{ l: string | null }>(`select rules_locked_at as l from public.campaign_settings where campaign_id = $1`, [campaign])).rows[0].l;
    expect(locked).not.toBeNull();
  });

  it("one vote per device per participant per week; other participants are fine", async () => {
    const key = device();
    expect((await vote(amaEntry, { key })).ok).toBe(true);
    expect(await vote(amaEntry, { key })).toMatchObject({ ok: false, code: "duplicate" });
    expect((await vote(kofiEntry, { key })).ok).toBe(true);
  });

  it("once_per_week allows only one vote per device per week", async () => {
    await setRules({ strategy: "once_per_week" });
    const key = device();
    expect((await vote(amaEntry, { key })).ok).toBe(true);
    expect(await vote(kofiEntry, { key })).toMatchObject({ ok: false, code: "already_voted_this_week" });
  });

  it("multiple allows repeat votes up to the daily cap", async () => {
    await setRules({ strategy: "multiple", daily_cap: 3 });
    const key = device();
    for (let i = 0; i < 3; i++) expect((await vote(amaEntry, { key })).ok).toBe(true);
    expect(await vote(amaEntry, { key })).toMatchObject({ ok: false, code: "daily_cap" });
  });

  it("hides totals when the campaign doesn't show them", async () => {
    await db.query(`update public.campaign_settings set public_vote_totals = false where campaign_id = $1`, [campaign]);
    const r = await vote(kofiEntry);
    expect(r.ok).toBe(true);
    expect(r.votes).toBeNull();
    await db.query(`update public.campaign_settings set public_vote_totals = true where campaign_id = $1`, [campaign]);
  });
});

describe("eligibility rules", () => {
  it("rejects self-votes and (optionally) votes from participants", async () => {
    expect(await vote(amaEntry, { key: `u:${ama}`, user: ama })).toMatchObject({ ok: false, code: "self_vote" });
    await setRules({ strategy: "per_participant_per_week" }, { participants_can_vote: false });
    expect(await vote(kofiEntry, { key: `u:${ama}`, user: ama })).toMatchObject({ ok: false, code: "participants_cannot_vote" });
    await db.query(`update public.campaign_settings set participants_can_vote = true where campaign_id = $1`, [campaign]);
    expect((await vote(kofiEntry, { key: `u:${ama}`, user: ama })).ok).toBe(true);
  });

  it("rejects suspended signed-in voters", async () => {
    const sus = await createUser(db, { email: "sus@example.com" });
    await db.query(`update public.profiles set account_status = 'suspended', suspended_reason = 'x' where id = $1`, [sus]);
    expect(await vote(amaEntry, { key: `u:${sus}`, user: sus })).toMatchObject({ ok: false, code: "voter_suspended" });
  });

  it("rejects malformed device keys", async () => {
    expect(await vote(amaEntry, { key: "d:not-hex!" })).toMatchObject({ ok: false, code: "invalid_device" });
  });

  it("enforces the per-IP cap for one participant per week", async () => {
    await setRules({ strategy: "per_participant_per_week", rate_limit_per_minute: 600 }, { ip_votes_per_participant_week: 2 });
    for (let i = 0; i < 2; i++) expect((await vote(kofiEntry, { ip: "household" })).ok).toBe(true);
    expect(await vote(kofiEntry, { ip: "household" })).toMatchObject({ ok: false, code: "ip_cap" });
    expect((await vote(amaEntry, { ip: "household" })).ok).toBe(true);
  });

  it("rate-limits a device per minute and an IP per hour", async () => {
    await setRules({ strategy: "multiple", daily_cap: 1000, rate_limit_per_minute: 2 });
    const key = device();
    expect((await vote(amaEntry, { key })).ok).toBe(true);
    expect((await vote(amaEntry, { key })).ok).toBe(true);
    expect(await vote(amaEntry, { key })).toMatchObject({ ok: false, code: "rate_limited" });

    await setRules({ strategy: "per_participant_per_week", rate_limit_per_minute: 600 }, { ip_votes_per_hour: 1 });
    expect((await vote(amaEntry, { ip: "busy-ip" })).ok).toBe(true);
    expect(await vote(kofiEntry, { ip: "busy-ip" })).toMatchObject({ ok: false, code: "rate_limited" });
  });

  it("rejects non-approved, flagged or disqualified targets, and closed or paused voting", async () => {
    const before = await tally(cpAma);
    await as(db, ctx(admin), async (tx) => {
      await tx.query(`select public.transition_submission($1, 'flagged', 'Check')`, [amaEntry]);
      await tx.exec(`reset role`);
      await tx.exec(`set local role service_role`);
      const r = (await tx.query<{ r: VoteResult }>(`select public.cast_vote($1, null, $2, null, null, null) as r`, [device(), amaEntry])).rows[0].r;
      expect(r.code).toBe("submission_not_eligible");
    });
    await as(db, ctx(admin), async (tx) => {
      await tx.query(`select public.disqualify_participant($1, 'Rules')`, [cpAma]);
      await tx.exec(`reset role`);
      await tx.exec(`set local role service_role`);
      const r = (await tx.query<{ r: VoteResult }>(`select public.cast_vote($1, null, $2, null, null, null) as r`, [device(), amaEntry])).rows[0].r;
      expect(r.code).toBe("submission_not_eligible");
    });
    await as(db, ctx(admin), async (tx) => {
      await tx.query(`select public.set_campaign_status($1, 'pause')`, [campaign]);
      await tx.exec(`reset role`);
      await tx.exec(`set local role service_role`);
      const r = (await tx.query<{ r: VoteResult }>(`select public.cast_vote($1, null, $2, null, null, null) as r`, [device(), amaEntry])).rows[0].r;
      expect(r.code).toBe("campaign_not_active");
    });
    expect(await tally(cpAma)).toBe(before);
  });

  it("audits rejected attempts as well as accepted ones", async () => {
    const key = device();
    await vote(amaEntry, { key });
    await vote(amaEntry, { key });
    const rows = await db.query<{ action: string; reason_code: string }>(
      `select action, reason_code from public.vote_audit_logs where voter_key = $1 order by created_at`,
      [key],
    );
    expect(rows.rows).toEqual([
      { action: "cast", reason_code: "ok" },
      { action: "rejected", reason_code: "duplicate" },
    ]);
  });
});

describe("security", () => {
  it("only the server can cast votes; nobody can write votes or tallies directly", async () => {
    for (const who of [{ role: "anon" as const }, ctx(ama)]) {
      expect(
        await rejects(as(db, who, (tx) => tx.query(`select public.cast_vote('d:${"0".repeat(64)}', null, $1, null, null, null)`, [amaEntry]))),
      ).toMatch(/permission denied/);
    }
    expect(await rejects(as(db, ctx(admin), (tx) => tx.query(`update public.participant_week_tallies set valid_votes = 999`)))).toMatch(/permission denied/);
    expect(await rejects(as(db, ctx(admin), (tx) => tx.query(`delete from public.votes`)))).toMatch(/permission denied/);
  });

  it("staff of the campaign can see votes; others can't", async () => {
    const seen = (u: string) => as(db, ctx(u), async (tx) => (await tx.query(`select id from public.votes where campaign_id = $1`, [campaign])).rows.length);
    expect(await seen(admin)).toBeGreaterThan(0);
    expect(await seen(otherAdmin)).toBe(0);
    expect(await seen(ama)).toBe(0);
  });
});

describe("invalidation and restore", () => {
  it("requires the campaign admin and a reason; totals follow", async () => {
    const r = await vote(kofiEntry);
    const cpKofi = (await db.query<{ c: string }>(`select campaign_participant_id as c from public.submissions where id = $1`, [kofiEntry])).rows[0].c;
    const before = await tally(cpKofi);
    expect(await rejects(as(db, ctx(otherAdmin), (tx) => tx.query(`select public.invalidate_votes($1, 'x')`, [[r.vote_id]])))).toMatch(/not an administrator/);
    expect(await rejects(as(db, ctx(admin), (tx) => tx.query(`select public.invalidate_votes($1, ' ')`, [[r.vote_id]])))).toMatch(/reason is required/);

    await asCommit(db, ctx(admin), (tx) => tx.query(`select public.invalidate_votes($1, 'Bot cluster')`, [[r.vote_id]]));
    expect(await tally(cpKofi)).toBe(before - 1);
    await asCommit(db, ctx(admin), (tx) => tx.query(`select public.restore_vote($1)`, [r.vote_id]));
    expect(await tally(cpKofi)).toBe(before);
  });

  it("can't restore a vote when the voter has since voted again", async () => {
    const key = device();
    const first = await vote(kofiEntry, { key });
    await asCommit(db, ctx(admin), (tx) => tx.query(`select public.invalidate_votes($1, 'Mistake')`, [[first.vote_id]]));
    expect((await vote(kofiEntry, { key })).ok).toBe(true);
    expect(await rejects(as(db, ctx(admin), (tx) => tx.query(`select public.restore_vote($1)`, [first.vote_id])))).toMatch(/can't be restored/);
  });

  it("reconcile_tallies finds no drift after all of the above", async () => {
    const fixed = await asCommit(db, service, async (tx) => (await tx.query<{ n: number }>(`select public.reconcile_tallies($1) as n`, [campaign])).rows[0].n);
    expect(fixed).toBe(0);
  });
});

describe("suspicious activity", () => {
  it("flags many devices voting from one network", async () => {
    for (let i = 0; i < 16; i++) await vote(kofiEntry, { net: "farm-network" });
    await db.query(`select public.detect_suspicious_votes()`);
    const flagged = await db.query<{ n: number }>(
      `select count(*)::int as n from public.votes where ip_net_hash = 'farm-network' and 'many_devices_one_network' = any (suspicious_flags)`,
    );
    expect(flagged.rows[0].n).toBe(16);
    const stats = await as(db, ctx(admin), async (tx) => (await tx.query<{ s: { flagged: number } }>(`select public.campaign_vote_stats($1) as s`, [campaign])).rows[0].s);
    expect(stats.flagged).toBeGreaterThanOrEqual(16);
    const outsider = await as(db, ctx(otherAdmin), async (tx) => (await tx.query<{ s: unknown }>(`select public.campaign_vote_stats($1) as s`, [campaign])).rows[0].s);
    expect(outsider).toBeNull();
  });
});
