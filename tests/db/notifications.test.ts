import { beforeAll, describe, expect, it } from "vitest";
import { as, asCommit, createTestDb, createUser, makeSuperAdmin, rejects, type Db } from "./harness";

let db: Db;
let admin: string;
let ama: string; // submits
let kofi: string; // doesn't submit
let campaign: string;
let week1: string;

const DAY = 86_400_000;
const iso = (d: number) => new Date(Date.now() + d * DAY).toISOString();
const ctx = (id: string) => ({ role: "authenticated" as const, userId: id });
const service = { role: "service_role" as const };

const notes = async (user: string, type: string) =>
  (await db.query<{ n: number }>(`select count(*)::int as n from public.notifications where user_id = $1 and type = $2`, [user, type])).rows[0].n;

beforeAll(async () => {
  db = await createTestDb();
  const superAdmin = await createUser(db, { email: "super@example.com" });
  await makeSuperAdmin(db, superAdmin);
  admin = await createUser(db, { email: "admin@example.com" });
  ama = await createUser(db, { email: "ama@example.com" });
  kofi = await createUser(db, { email: "kofi@example.com" });
  campaign = await asCommit(db, ctx(superAdmin), async (tx) =>
    (
      await tx.query<{ id: string }>(`select public.create_campaign_with_weeks($1) as id`, [
        { title: "Remind", slug: "remind", topic: "Reminder tests", start_date: iso(-1), duration_weeks: 2,
          registration_opens_at: iso(-2), registration_closes_at: iso(5), admin_user_id: admin },
      ])
    ).rows[0].id,
  );
  await asCommit(db, ctx(admin), (tx) => tx.query(`select public.set_campaign_status($1, 'publish')`, [campaign]));
  week1 = (await db.query<{ id: string }>(`select id from public.campaign_weeks where campaign_id = $1 and week_number = 1`, [campaign])).rows[0].id;
  for (const [user, name] of [[ama, "Ama"], [kofi, "Kofi"]] as const) {
    await asCommit(db, ctx(user), (tx) => tx.query(`select public.become_participant($1, '+233200000000', null)`, [name]));
    await asCommit(db, ctx(user), (tx) => tx.query(`select public.join_campaign($1, true)`, [campaign]));
  }
  // Ama submits and is approved.
  const id = await asCommit(db, ctx(ama), async (tx) => (await tx.query<{ id: string }>(`select public.create_submission($1, 'Mine') as id`, [week1])).rows[0].id);
  const path = (await db.query<{ p: string }>(`select campaign_id || '/' || campaign_week_id || '/' || campaign_participant_id || '/' || id || '/f.jpg' as p from public.submissions where id = $1`, [id])).rows[0].p;
  await db.query(`insert into storage.objects (bucket_id, name, metadata) values ('submissions', $1, '{"size":100,"mimetype":"image/jpeg"}')`, [path]);
  await asCommit(db, service, (tx) => tx.query(`select public.register_submission_media($1, $2, $3, null, 'image', 'f.jpg')`, [ama, id, path]));
  await asCommit(db, ctx(ama), (tx) => tx.query(`select public.submit_submission($1)`, [id]));
  await asCommit(db, ctx(admin), (tx) => tx.query(`select public.transition_submission($1, 'approved')`, [id]));
}, 180_000);

describe("scheduled reminders", () => {
  it("warns only participants who haven't entered when the deadline is under 24 h away, once", async () => {
    await db.query(`update public.campaign_weeks set submission_deadline = now() + interval '6 hours', voting_opens_at = now() + interval '6 hours' where id = $1`, [week1]);
    await db.query(`select public.run_scheduler()`);
    await db.query(`select public.run_scheduler()`);
    expect(await notes(kofi, "submission_deadline_soon")).toBe(1);
    expect(await notes(ama, "submission_deadline_soon")).toBe(0);
  });

  it("tells participants with approved entries that voting closes soon, once", async () => {
    await asCommit(db, ctx(admin), (tx) => tx.query(`select public.set_week_status($1, 'open_voting')`, [week1]));
    await db.query(`update public.campaign_weeks set voting_closes_at = now() + interval '3 hours' where id = $1`, [week1]);
    await db.query(`select public.run_scheduler()`);
    await db.query(`select public.run_scheduler()`);
    expect(await notes(ama, "voting_closing_soon")).toBe(1);
    expect(await notes(kofi, "voting_closing_soon")).toBe(0);
  });

  it("only the scheduler can send reminders", async () => {
    expect(await rejects(as(db, ctx(ama), (tx) => tx.query(`select public.send_scheduled_reminders()`)))).toMatch(/permission denied/);
  });
});

describe("preferences", () => {
  it("mutes chosen types for the caller only", async () => {
    await asCommit(db, ctx(kofi), (tx) => tx.query(`select public.set_notification_preferences($1)`, [["campaign_published"]]));
    const prefs = await as(db, ctx(kofi), async (tx) =>
      (await tx.query<{ type: string; enabled: boolean }>(`select type, enabled from public.notification_preferences where type in ('campaign_published', 'voting_opened') order by type`)).rows,
    );
    expect(prefs).toEqual([
      { type: "campaign_published", enabled: false },
      { type: "voting_opened", enabled: true },
    ]);
    const before = await notes(kofi, "campaign_published");
    await db.query(`select public.emit_notification($1, 'campaign_published', 'x')`, [kofi]);
    expect(await notes(kofi, "campaign_published")).toBe(before);
    await db.query(`select public.emit_notification($1, 'campaign_published', 'x')`, [ama]);
    expect(await notes(ama, "campaign_published")).toBeGreaterThan(0);
  });

  it("anon can't set preferences", async () => {
    expect(await rejects(as(db, { role: "anon" }, (tx) => tx.query(`select public.set_notification_preferences('{}')`)))).toMatch(/permission denied/);
  });
});
