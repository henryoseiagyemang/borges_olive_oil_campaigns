import { beforeAll, describe, expect, it } from "vitest";
import { as, asCommit, createTestDb, createUser, makeSuperAdmin, type Db } from "./harness";

let db: Db;
let admin: string;
let campaign: string;
let week1: string;
const entries: Record<string, string> = {};

const DAY = 86_400_000;
const iso = (d: number) => new Date(Date.now() + d * DAY).toISOString();
const ctx = (id: string) => ({ role: "authenticated" as const, userId: id });
const anon = { role: "anon" as const };

async function addEntry(user: string, name: string, title: string, kind: "image" | "video", approve: boolean) {
  await asCommit(db, ctx(user), (tx) => tx.query(`select public.become_participant($1, '+233200000000', 'Hello there')`, [name]));
  await asCommit(db, ctx(user), (tx) => tx.query(`select public.join_campaign($1, true)`, [campaign]));
  const id = await asCommit(db, ctx(user), async (tx) =>
    (await tx.query<{ id: string }>(`select public.create_submission($1, $2) as id`, [week1, title])).rows[0].id,
  );
  const prefix = (
    await db.query<{ p: string }>(
      `select campaign_id || '/' || campaign_week_id || '/' || campaign_participant_id || '/' || id || '/' as p from public.submissions where id = $1`,
      [id],
    )
  ).rows[0].p;
  const mime = kind === "image" ? "image/jpeg" : "video/mp4";
  await db.query(`insert into storage.objects (bucket_id, name, metadata) values ('submissions', $1, $2)`, [
    `${prefix}file.${kind === "image" ? "jpg" : "mp4"}`,
    { size: 1000, mimetype: mime },
  ]);
  await asCommit(db, { role: "service_role" }, (tx) =>
    tx.query(`select public.register_submission_media($1, $2, $3, null, $4, 'f', 800, 600, $5)`, [
      user,
      id,
      `${prefix}file.${kind === "image" ? "jpg" : "mp4"}`,
      kind,
      kind === "video" ? 30 : null,
    ]),
  );
  await asCommit(db, ctx(user), (tx) => tx.query(`select public.submit_submission($1)`, [id]));
  if (approve) await asCommit(db, ctx(admin), (tx) => tx.query(`select public.transition_submission($1, 'approved')`, [id]));
  entries[title] = id;
  return id;
}

beforeAll(async () => {
  db = await createTestDb();
  const superAdmin = await createUser(db, { email: "super@example.com" });
  await makeSuperAdmin(db, superAdmin);
  admin = await createUser(db, { email: "admin@example.com" });
  campaign = await asCommit(db, ctx(superAdmin), async (tx) =>
    (
      await tx.query<{ id: string }>(`select public.create_campaign_with_weeks($1) as id`, [
        { title: "Gallery", slug: "gallery", topic: "Everyday olive oil", start_date: iso(-1), duration_weeks: 2,
          registration_opens_at: iso(-2), registration_closes_at: iso(5), admin_user_id: admin },
      ])
    ).rows[0].id,
  );
  await asCommit(db, ctx(admin), (tx) => tx.query(`select public.set_campaign_status($1, 'publish')`, [campaign]));
  week1 = (await db.query<{ id: string }>(`select id from public.campaign_weeks where campaign_id = $1 and week_number = 1`, [campaign])).rows[0].id;

  const users = await Promise.all(
    ["ama", "kofi", "efua", "yaw", "pending"].map((n) => createUser(db, { email: `${n}@example.com` })),
  );
  await addEntry(users[0], "Ama Mensah", "Olive grove sunrise", "image", true);
  await addEntry(users[1], "Kofi Boateng", "Kitchen dance", "video", true);
  await addEntry(users[2], "Efua Asante", "Market colours", "image", true);
  await addEntry(users[3], "Yaw Darko", "Family table", "image", true);
  await addEntry(users[4], "Pending Person", "Not yet approved", "image", false);
}, 180_000);

const gallery = (args: { week?: string; kind?: string; q?: string; beforeAt?: string; beforeId?: string; limit?: number } = {}) =>
  as(db, anon, async (tx) =>
    (
      await tx.query<Record<string, unknown>>(
        `select * from public.public_gallery($1, $2, $3::public.media_kind, $4, $5, $6, $7)`,
        [campaign, args.week ?? null, args.kind ?? null, args.q ?? null, args.beforeAt ?? null, args.beforeId ?? null, args.limit ?? 24],
      )
    ).rows,
  );

describe("public gallery", () => {
  it("lists only approved entries, newest first, without private fields", async () => {
    const rows = await gallery();
    expect(rows.map((r) => r.title)).toEqual(["Family table", "Market colours", "Kitchen dance", "Olive grove sunrise"]);
    const keys = Object.keys(rows[0]);
    expect(keys).not.toContain("email");
    expect(keys).not.toContain("phone");
    expect(rows[0].participant_number).toMatch(/^BRG-/);
  });

  it("filters by media type, week and search text", async () => {
    expect((await gallery({ kind: "video" })).map((r) => r.title)).toEqual(["Kitchen dance"]);
    expect((await gallery({ week: week1 })).length).toBe(4);
    expect((await gallery({ q: "efua" })).map((r) => r.title)).toEqual(["Market colours"]);
    expect((await gallery({ q: "olive" })).map((r) => r.title)).toEqual(["Olive grove sunrise"]);
  });

  it("paginates with a stable cursor", async () => {
    const page1 = await gallery({ limit: 2 });
    const last = page1[page1.length - 1];
    const page2 = await gallery({ limit: 2, beforeAt: String((last.approved_at as Date).toISOString?.() ?? last.approved_at), beforeId: String(last.submission_id) });
    expect([...page1, ...page2].map((r) => r.title)).toEqual(["Family table", "Market colours", "Kitchen dance", "Olive grove sunrise"]);
  });
});

describe("public entry, media and profiles", () => {
  it("returns approved entries only", async () => {
    const approved = await as(db, anon, async (tx) =>
      (await tx.query<{ e: { title: string; media: unknown[]; participant: Record<string, unknown> } }>(`select public.public_entry($1) as e`, [entries["Kitchen dance"]])).rows[0].e,
    );
    expect(approved.title).toBe("Kitchen dance");
    expect(approved.media).toHaveLength(1);
    expect(Object.keys(approved.participant).sort()).toEqual(["avatar_path", "full_name", "participant_number"]);

    const pending = await as(db, anon, async (tx) =>
      (await tx.query<{ e: unknown }>(`select public.public_entry($1) as e`, [entries["Not yet approved"]])).rows[0].e,
    );
    expect(pending).toBeNull();
  });

  it("serves media paths only for public entries", async () => {
    const media = await db.query<{ id: string; submission_id: string }>(`select id, submission_id from public.submission_media`);
    const pendingMedia = media.rows.find((m) => m.submission_id === entries["Not yet approved"])!;
    const publicMedia = media.rows.find((m) => m.submission_id === entries["Kitchen dance"])!;
    const lookup = (id: string) =>
      as(db, anon, async (tx) => (await tx.query(`select * from public.public_media_object($1)`, [id])).rows.length);
    expect(await lookup(publicMedia.id)).toBe(1);
    expect(await lookup(pendingMedia.id)).toBe(0);
  });

  it("shows public profiles without contact details, and hides disqualified participants' entries", async () => {
    const number = (
      await db.query<{ n: string }>(
        `select pa.participant_number as n from public.participants pa join public.profiles pr on pr.id = pa.user_id where pr.email = 'ama@example.com'`,
      )
    ).rows[0].n;
    const profile = await as(db, anon, async (tx) =>
      (await tx.query<{ p: Record<string, unknown> & { entries: unknown[] } }>(`select public.public_participant($1) as p`, [number.toLowerCase()])).rows[0].p,
    );
    expect(profile.full_name).toBe("Ama Mensah");
    expect(profile.bio).toBe("Hello there");
    expect(profile).not.toHaveProperty("email");
    expect(profile).not.toHaveProperty("phone");
    expect(profile.entries).toHaveLength(1);

    const cp = (
      await db.query<{ id: string }>(
        `select cp.id from public.campaign_participants cp join public.participants pa on pa.id = cp.participant_id where pa.participant_number = $1`,
        [number],
      )
    ).rows[0].id;
    await asCommit(db, ctx(admin), (tx) => tx.query(`select public.disqualify_participant($1, 'Rule breach')`, [cp]));
    expect((await gallery()).map((r) => r.title)).not.toContain("Olive grove sunrise");
    const hidden = await as(db, anon, async (tx) =>
      (await tx.query<{ p: unknown }>(`select public.public_participant($1) as p`, [number])).rows[0].p,
    );
    expect(hidden).toBeNull();
  });
});
