import { beforeAll, describe, expect, it } from "vitest";
import { as, asCommit, createTestDb, createUser, makeSuperAdmin, rejects, type Db } from "./harness";

let db: Db;
let superAdmin: string;
let adminA: string;
let modA: string;
let adminB: string;
let ama: string;
let kofi: string;
let outsider: string;
let campaignA: string;
let campaignB: string;
let week1: string;
let week2: string;
let cpAma: string;
let cpKofi: string;

const DAY = 86_400_000;
const iso = (d: number) => new Date(Date.now() + d * DAY).toISOString();
const ctx = (id: string) => ({ role: "authenticated" as const, userId: id });
const service = { role: "service_role" as const };

async function liveCampaign(slug: string, admin: string) {
  const id = await asCommit(db, ctx(superAdmin), async (tx) =>
    (
      await tx.query<{ id: string }>(`select public.create_campaign_with_weeks($1) as id`, [
        {
          title: slug,
          slug,
          topic: "Topic",
          start_date: iso(-1),
          duration_weeks: 3,
          registration_opens_at: iso(-2),
          registration_closes_at: iso(10),
          admin_user_id: admin,
        },
      ])
    ).rows[0].id,
  );
  await asCommit(db, ctx(admin), (tx) => tx.query(`select public.set_campaign_status($1, 'publish')`, [id]));
  // Media rules for the tests: up to 2 photos and 1 video, 10 MB.
  await db.query(
    `update public.campaign_weeks set max_images = 2, max_videos = 1, max_file_size_mb = 10, allowed_media = '{image,video}' where campaign_id = $1`,
    [id],
  );
  return id;
}

async function joinAs(user: string, name: string, campaign: string) {
  await asCommit(db, ctx(user), (tx) => tx.query(`select public.become_participant($1, '+233200000000', null)`, [name]));
  return asCommit(db, ctx(user), async (tx) =>
    (await tx.query<{ id: string }>(`select public.join_campaign($1, true) as id`, [campaign])).rows[0].id,
  );
}

const createSubmission = (user: string, week: string, title = "My breakfast") =>
  asCommit(db, ctx(user), async (tx) =>
    (await tx.query<{ id: string }>(`select public.create_submission($1, $2, 'Caption') as id`, [week, title])).rows[0].id,
  );

async function pathFor(submission: string, file: string) {
  const { rows } = await db.query<{ p: string }>(
    `select campaign_id || '/' || campaign_week_id || '/' || campaign_participant_id || '/' || id || '/' || $2 as p
       from public.submissions where id = $1`,
    [submission, file],
  );
  return rows[0].p;
}

/** Simulates the storage upload the browser does (as the user, through storage RLS). */
const upload = (user: string, name: string, size = 1_000_000, mimetype = "image/jpeg") =>
  asCommit(db, ctx(user), (tx) =>
    tx.query(`insert into storage.objects (bucket_id, name, owner, metadata) values ('submissions', $1, $2, $3)`, [
      name,
      user,
      { size, mimetype },
    ]),
  );

/** What the server action does after checking magic bytes. */
const register = (user: string, submission: string, path: string, kind: "image" | "video", extra: { thumb?: string; duration?: number } = {}) =>
  asCommit(db, service, async (tx) =>
    (
      await tx.query<{ id: string }>(
        `select public.register_submission_media($1, $2, $3, $4, $5, 'file.jpg', 1080, 1080, $6) as id`,
        [user, submission, path, extra.thumb ?? null, kind, extra.duration ?? null],
      )
    ).rows[0].id,
  );

beforeAll(async () => {
  db = await createTestDb();
  superAdmin = await createUser(db, { email: "super@example.com" });
  adminA = await createUser(db, { email: "admin.a@example.com" });
  modA = await createUser(db, { email: "mod.a@example.com" });
  adminB = await createUser(db, { email: "admin.b@example.com" });
  ama = await createUser(db, { email: "ama@example.com" });
  kofi = await createUser(db, { email: "kofi@example.com" });
  outsider = await createUser(db, { email: "outsider@example.com" });
  await makeSuperAdmin(db, superAdmin);
  campaignA = await liveCampaign("sub-a", adminA);
  campaignB = await liveCampaign("sub-b", adminB);
  await asCommit(db, ctx(superAdmin), (tx) => tx.query(`select public.assign_campaign_staff($1, 'mod.a@example.com', 'moderator')`, [campaignA]));
  const weeks = (await db.query<{ id: string }>(`select id from public.campaign_weeks where campaign_id = $1 order by week_number`, [campaignA])).rows;
  week1 = weeks[0].id;
  week2 = weeks[1].id;
  cpAma = await joinAs(ama, "Ama Mensah", campaignA);
  cpKofi = await joinAs(kofi, "Kofi Boateng", campaignA);
}, 120_000);

describe("drafts", () => {
  it("creates one entry per participant per week and reuses it", async () => {
    const first = await createSubmission(ama, week1);
    const again = await createSubmission(ama, week1, "Renamed");
    expect(again).toBe(first);
    const { rows } = await db.query<{ title: string; status: string }>(`select title, status::text from public.submissions where id = $1`, [first]);
    expect(rows[0]).toEqual({ title: "Renamed", status: "draft" });
  });

  it("rejects non-participants and weeks that aren't open", async () => {
    expect(await rejects(createSubmission(outsider, week1))).toMatch(/Join this campaign/);
    expect(await rejects(createSubmission(ama, week2))).toMatch(/closed/);
  });

  it("nobody writes the submissions tables directly", async () => {
    expect(
      await rejects(as(db, ctx(ama), (tx) => tx.query(`update public.submissions set status = 'approved'`))),
    ).toMatch(/permission denied/);
  });
});

describe("uploads and media registration", () => {
  let entry: string;
  beforeAll(async () => {
    entry = await createSubmission(ama, week1);
  });

  it("lets the owner upload only into their own entry's folder", async () => {
    await upload(ama, await pathFor(entry, "photo-1.jpg"));
    const kofiEntry = await createSubmission(kofi, week1);
    expect(await rejects(upload(ama, await pathFor(kofiEntry, "sneaky.jpg")))).toMatch(/row-level security/);
    expect(await rejects(upload(ama, `${campaignA}/${week1}/${cpAma}/not-a-uuid/x.jpg`))).toMatch(/row-level security/);
  });

  it("only the server can register media, and only for files that really exist", async () => {
    const path = await pathFor(entry, "photo-1.jpg");
    expect(
      await rejects(as(db, ctx(ama), (tx) => tx.query(`select public.register_submission_media($1, $2, $3, null, 'image', 'x.jpg')`, [ama, entry, path]))),
    ).toMatch(/permission denied/);
    expect(await rejects(register(ama, entry, await pathFor(entry, "missing.jpg"), "image"))).toMatch(/didn't complete/);
    expect(await rejects(register(kofi, entry, path, "image"))).toMatch(/Entry not found/);
    await register(ama, entry, path, "image");
  });

  it("enforces the week's file size, count and video length limits", async () => {
    const big = await pathFor(entry, "big.jpg");
    await upload(ama, big, 20 * 1024 * 1024);
    expect(await rejects(register(ama, entry, big, "image"))).toMatch(/10 MB or smaller/);

    const p2 = await pathFor(entry, "photo-2.jpg");
    await upload(ama, p2);
    await register(ama, entry, p2, "image");
    const p3 = await pathFor(entry, "photo-3.jpg");
    await upload(ama, p3);
    expect(await rejects(register(ama, entry, p3, "image"))).toMatch(/limit of 2 photos/);

    const longVideo = await pathFor(entry, "long.mp4");
    await upload(ama, longVideo, 5_000_000, "video/mp4");
    expect(await rejects(register(ama, entry, longVideo, "video", { duration: 120 }))).toMatch(/90 seconds or shorter/);
    await register(ama, entry, longVideo, "video", { duration: 89.5 });
  });

  it("other users can't read draft files; staff of the campaign can", async () => {
    const path = await pathFor(entry, "photo-1.jpg");
    const count = (user?: string) =>
      as(db, user ? ctx(user) : { role: "anon" }, async (tx) =>
        (await tx.query(`select id from storage.objects where bucket_id = 'submissions' and name = $1`, [path])).rows.length,
      );
    expect(await count(kofi)).toBe(0);
    expect(await count()).toBe(0);
    expect(await count(adminB)).toBe(0);
    expect(await count(modA)).toBe(1);
    expect(await count(ama)).toBe(1);
  });
});

describe("submitting and moderating", () => {
  let entry: string;
  beforeAll(async () => {
    entry = (await db.query<{ id: string }>(`select id from public.submissions where campaign_participant_id = $1 and campaign_week_id = $2`, [cpAma, week1])).rows[0].id;
  });

  it("needs at least one file, then moves to pending review and notifies the participant", async () => {
    const empty = await createSubmission(kofi, week1);
    expect(await rejects(asCommit(db, ctx(kofi), (tx) => tx.query(`select public.submit_submission($1)`, [empty])))).toMatch(/at least one photo/);

    await asCommit(db, ctx(ama), (tx) => tx.query(`select public.submit_submission($1)`, [entry]));
    const note = await as(db, ctx(ama), async (tx) =>
      (await tx.query<{ type: string }>(`select type from public.notifications where type = 'submission_received'`)).rows.length,
    );
    expect(note).toBe(1);
    expect(await rejects(asCommit(db, ctx(ama), (tx) => tx.query(`select public.update_submission($1, 'Edit', null)`, [entry])))).toMatch(/can no longer be edited/);
  });

  it("only this campaign's staff can moderate; rejecting needs a reason", async () => {
    expect(await rejects(as(db, ctx(adminB), (tx) => tx.query(`select public.transition_submission($1, 'approved')`, [entry])))).toMatch(/not on this campaign/);
    expect(await rejects(as(db, ctx(modA), (tx) => tx.query(`select public.transition_submission($1, 'rejected')`, [entry])))).toMatch(/reason is required/);
  });

  it("the moderation queue shows pending entries to staff only", async () => {
    const forMod = await as(db, ctx(modA), async (tx) =>
      (await tx.query<{ title: string; media: unknown[] }>(`select title, media from public.moderation_queue()`)).rows,
    );
    expect(forMod).toHaveLength(1);
    expect(forMod[0].media).toHaveLength(3);
    const forOther = await as(db, ctx(adminB), async (tx) => (await tx.query(`select * from public.moderation_queue()`)).rows.length);
    expect(forOther).toBe(0);
  });

  it("reject → participant fixes and resubmits → approve makes it public", async () => {
    await asCommit(db, ctx(modA), (tx) => tx.query(`select public.transition_submission($1, 'rejected', 'Image too dark')`, [entry]));
    const feedback = await as(db, ctx(ama), async (tx) =>
      (await tx.query<{ rejection_reason: string }>(`select rejection_reason from public.submissions where id = $1`, [entry])).rows[0],
    );
    expect(feedback.rejection_reason).toBe("Image too dark");

    await asCommit(db, ctx(ama), (tx) => tx.query(`select public.update_submission($1, 'Brighter breakfast', null)`, [entry]));
    await asCommit(db, ctx(ama), (tx) => tx.query(`select public.submit_submission($1)`, [entry]));
    await asCommit(db, ctx(modA), (tx) => tx.query(`select public.transition_submission($1, 'approved')`, [entry]));

    const publicView = await as(db, { role: "anon" }, async (tx) => ({
      submissions: (await tx.query(`select id from public.submissions where id = $1`, [entry])).rows.length,
      media: (await tx.query(`select id from public.submission_media where submission_id = $1`, [entry])).rows.length,
      objects: (await tx.query(`select id from storage.objects where bucket_id = 'submissions' and name like $1`, [`%/${entry}/%`])).rows.length,
    }));
    expect(publicView.submissions).toBe(1);
    expect(publicView.media).toBe(3);
    expect(publicView.objects).toBeGreaterThan(0);

    const log = await as(db, ctx(ama), async (tx) =>
      (await tx.query<{ to_status: string }>(`select to_status::text from public.moderation_logs where submission_id = $1 order by created_at`, [entry])).rows.map((r) => r.to_status),
    );
    expect(log).toEqual(["pending_review", "rejected", "pending_review", "approved"]);
  });

  it("blocks invalid transitions and withdrawing approved entries; flagging hides it again", async () => {
    expect(await rejects(as(db, ctx(modA), (tx) => tx.query(`select public.transition_submission($1, 'rejected', 'x')`, [entry])))).toMatch(/can't be marked/);
    expect(await rejects(as(db, ctx(ama), (tx) => tx.query(`select public.withdraw_submission($1)`, [entry])))).toMatch(/can't be withdrawn/);
    await as(db, ctx(modA), async (tx) => {
      await tx.query(`select public.transition_submission($1, 'flagged', 'Reported by a voter')`, [entry]);
      await tx.exec(`set local role anon`);
      const visible = (await tx.query(`select id from public.submissions where id = $1`, [entry])).rows.length;
      expect(visible).toBe(0);
    });
  });

  it("disqualified participants' approved entries disappear from public view", async () => {
    await as(db, ctx(adminA), async (tx) => {
      await tx.query(`select public.disqualify_participant($1, 'Rule breach')`, [cpAma]);
      await tx.exec(`set local role anon`);
      expect((await tx.query(`select id from public.submissions where id = $1`, [entry])).rows.length).toBe(0);
    });
  });
});

describe("late submissions", () => {
  it("closed weeks reject entries unless an admin grants an extension", async () => {
    await asCommit(db, ctx(adminA), (tx) => tx.query(`select public.set_week_status($1, 'close_submissions')`, [week1]));
    const newbie = await createUser(db, { email: "late@example.com" });
    await joinAs(newbie, "Late Lara", campaignA);
    expect(await rejects(createSubmission(newbie, week1))).toMatch(/closed/);

    const cp = (await db.query<{ id: string }>(
      `select cp.id from public.campaign_participants cp join public.participants p on p.id = cp.participant_id where p.user_id = $1`,
      [newbie],
    )).rows[0].id;
    expect(await rejects(as(db, ctx(modA), (tx) => tx.query(`select public.grant_submission_exception($1, $2, $3, 'Upload failed')`, [week1, cp, iso(1)])))).toMatch(/not an administrator/);
    await asCommit(db, ctx(adminA), (tx) => tx.query(`select public.grant_submission_exception($1, $2, $3, 'Upload failed')`, [week1, cp, iso(1)]));
    expect(await createSubmission(newbie, week1)).toBeTruthy();
    expect(cpKofi).toBeTruthy();
    expect(campaignB).toBeTruthy();
  });
});
