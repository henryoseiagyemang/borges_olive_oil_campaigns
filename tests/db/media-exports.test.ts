import { beforeAll, describe, expect, it } from "vitest";
import { as, asCommit, createTestDb, createUser, makeSuperAdmin, rejects, type Db } from "./harness";

let db: Db;
let admin: string;
let moderator: string;
let otherAdmin: string;
let campaign: string;
let week1: string;
const media: string[] = [];

const DAY = 86_400_000;
const iso = (d: number) => new Date(Date.now() + d * DAY).toISOString();
const ctx = (id: string) => ({ role: "authenticated" as const, userId: id });
const service = { role: "service_role" as const };

async function enter(name: string, approve: boolean, files = 1) {
  const user = await createUser(db, { email: `${name.toLowerCase()}@example.com` });
  await asCommit(db, ctx(user), (tx) => tx.query(`select public.become_participant($1, '+233200000000', null)`, [name]));
  await asCommit(db, ctx(user), (tx) => tx.query(`select public.join_campaign($1, true)`, [campaign]));
  const id = await asCommit(db, ctx(user), async (tx) => (await tx.query<{ id: string }>(`select public.create_submission($1, $2) as id`, [week1, `${name} entry`])).rows[0].id);
  for (let i = 0; i < files; i++) {
    const path = (await db.query<{ p: string }>(`select campaign_id || '/' || campaign_week_id || '/' || campaign_participant_id || '/' || id || '/f' || $2 || '.jpg' as p from public.submissions where id = $1`, [id, i])).rows[0].p;
    await db.query(`insert into storage.objects (bucket_id, name, metadata) values ('submissions', $1, '{"size":2000000,"mimetype":"image/jpeg"}')`, [path]);
    media.push(await asCommit(db, service, async (tx) => (await tx.query<{ id: string }>(`select public.register_submission_media($1, $2, $3, null, 'image', 'photo.jpg') as id`, [user, id, path])).rows[0].id));
  }
  await asCommit(db, ctx(user), (tx) => tx.query(`select public.submit_submission($1)`, [id]));
  if (approve) await asCommit(db, ctx(admin), (tx) => tx.query(`select public.transition_submission($1, 'approved')`, [id]));
}

beforeAll(async () => {
  db = await createTestDb();
  const superAdmin = await createUser(db, { email: "super@example.com" });
  await makeSuperAdmin(db, superAdmin);
  admin = await createUser(db, { email: "admin@example.com" });
  moderator = await createUser(db, { email: "mod@example.com" });
  otherAdmin = await createUser(db, { email: "other@example.com" });
  campaign = await asCommit(db, ctx(superAdmin), async (tx) =>
    (
      await tx.query<{ id: string }>(`select public.create_campaign_with_weeks($1) as id`, [
        { title: "Export", slug: "export", topic: "Export tests", start_date: iso(-1), duration_weeks: 2,
          registration_opens_at: iso(-2), registration_closes_at: iso(5), admin_user_id: admin },
      ])
    ).rows[0].id,
  );
  await asCommit(db, ctx(superAdmin), (tx) => tx.query(`select public.assign_campaign_staff($1, 'mod@example.com', 'moderator')`, [campaign]));
  await asCommit(db, ctx(admin), (tx) => tx.query(`select public.set_campaign_status($1, 'publish')`, [campaign]));
  week1 = (await db.query<{ id: string }>(`select id from public.campaign_weeks where campaign_id = $1 and week_number = 1`, [campaign])).rows[0].id;
  await enter("Ama", true, 2);
  await enter("Kofi", true, 1);
  await enter("Efua", false, 1); // pending review
}, 180_000);

describe("media library", () => {
  it("lists campaign media for staff with filters and totals", async () => {
    const all = await as(db, ctx(moderator), async (tx) =>
      (await tx.query<{ full_name: string; total_count: number; total_bytes: string }>(`select * from public.admin_media_library($1)`, [campaign])).rows,
    );
    expect(all).toHaveLength(4);
    expect(Number(all[0].total_count)).toBe(4);
    expect(Number(all[0].total_bytes)).toBe(8_000_000);

    const approved = await as(db, ctx(moderator), async (tx) =>
      (await tx.query(`select * from public.admin_media_library($1, null, null, '{approved}')`, [campaign])).rows.length,
    );
    expect(approved).toBe(3);
    const search = await as(db, ctx(moderator), async (tx) =>
      (await tx.query<{ full_name: string }>(`select * from public.admin_media_library($1, null, null, null, 'kofi')`, [campaign])).rows.map((r) => r.full_name),
    );
    expect(search).toEqual(["Kofi"]);
  });

  it("is empty for staff of other campaigns", async () => {
    const n = await as(db, ctx(otherAdmin), async (tx) => (await tx.query(`select * from public.admin_media_library($1)`, [campaign])).rows.length);
    expect(n).toBe(0);
  });
});

describe("export requests", () => {
  it("only campaign admins can export; moderators and other admins can't", async () => {
    expect(await rejects(as(db, ctx(moderator), (tx) => tx.query(`select public.request_media_export($1, 'campaign')`, [campaign])))).toMatch(/Only campaign administrators/);
    expect(await rejects(as(db, ctx(otherAdmin), (tx) => tx.query(`select public.request_media_export($1, 'campaign')`, [campaign])))).toMatch(/Only campaign administrators/);
  });

  it("plans a campaign export of approved media, one active export per person", async () => {
    const id = await asCommit(db, ctx(admin), async (tx) => (await tx.query<{ id: string }>(`select public.request_media_export($1, 'campaign') as id`, [campaign])).rows[0].id);
    const row = (await db.query<{ file_count: number; total_bytes: string; status: string }>(`select file_count, total_bytes, status::text from public.media_exports where id = $1`, [id])).rows[0];
    expect(row).toMatchObject({ file_count: 3, status: "queued" });
    expect(Number(row.total_bytes)).toBe(6_000_000);
    expect(await rejects(as(db, ctx(admin), (tx) => tx.query(`select public.request_media_export($1, 'week', $2)`, [campaign, week1])))).toMatch(/already have an export/);

    const manifest = await as(db, service, async (tx) =>
      (await tx.query<{ full_name: string; campaign_slug: string; week_number: number }>(`select * from public.media_export_manifest($1)`, [id])).rows,
    );
    expect(manifest.map((m) => m.full_name)).toEqual(["Ama", "Ama", "Kofi"]);
    expect(manifest[0].campaign_slug).toBe("export");

    // The runner claims it once; a second runner can't while the lease holds.
    const claim = () =>
      asCommit(db, service, async (tx) => (await tx.query<{ id: string | null }>(`select (public.claim_media_export($1)).id as id`, [id])).rows[0].id);
    expect(await claim()).toBe(id);
    expect(await claim()).toBeNull();
    await db.query(`update public.media_exports set status = 'ready' where id = $1`, [id]);
  });

  it("selection exports include exactly the chosen files (any status)", async () => {
    const pendingMedia = media[media.length - 1];
    const id = await asCommit(db, ctx(admin), async (tx) => (await tx.query<{ id: string }>(`select public.request_media_export($1, 'selection', null, $2) as id`, [campaign, [media[0], pendingMedia]])).rows[0].id);
    const count = (await db.query<{ n: number }>(`select file_count as n from public.media_exports where id = $1`, [id])).rows[0].n;
    expect(count).toBe(2);
    await db.query(`update public.media_exports set status = 'ready' where id = $1`, [id]);
  });

  it("requesters and campaign admins see exports; others don't; nobody writes directly", async () => {
    const seen = (u: string) => as(db, ctx(u), async (tx) => (await tx.query(`select id from public.media_exports`)).rows.length);
    expect(await seen(admin)).toBe(2);
    expect(await seen(otherAdmin)).toBe(0);
    expect(await seen(moderator)).toBe(0);
    expect(await rejects(as(db, ctx(admin), (tx) => tx.query(`update public.media_exports set status = 'ready'`)))).toMatch(/permission denied/);
    expect(await rejects(as(db, ctx(admin), (tx) => tx.query(`select * from public.media_export_manifest(gen_random_uuid())`)))).toMatch(/permission denied/);
  });
});
