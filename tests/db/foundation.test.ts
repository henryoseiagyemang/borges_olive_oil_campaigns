import { beforeAll, describe, expect, it } from "vitest";
import { as, createTestDb, createUser, makeSuperAdmin, rejects, type Db } from "./harness";

let db: Db;
let alice: string; // regular user
let bob: string; // regular user
let admin: string; // super admin

beforeAll(async () => {
  db = await createTestDb();
  alice = await createUser(db, { email: "alice@example.com", fullName: "Alice Mensah" });
  bob = await createUser(db, { email: "bob@example.com", fullName: "Bob Owusu", verified: false });
  admin = await createUser(db, { email: "admin@example.com", fullName: "Ada Admin" });
  await makeSuperAdmin(db, admin);
}, 60_000);

describe("profiles bootstrap", () => {
  it("creates a profile for every auth user with name and verification state", async () => {
    const { rows } = await db.query<{ email: string; full_name: string; verified: boolean }>(
      `select email::text, full_name, email_verified_at is not null as verified
         from public.profiles order by email`,
    );
    expect(rows).toEqual([
      { email: "admin@example.com", full_name: "Ada Admin", verified: true },
      { email: "alice@example.com", full_name: "Alice Mensah", verified: true },
      { email: "bob@example.com", full_name: "Bob Owusu", verified: false },
    ]);
  });

  it("mirrors email confirmation from auth.users", async () => {
    await db.query(`update auth.users set email_confirmed_at = now() where id = $1`, [bob]);
    const { rows } = await db.query<{ verified: boolean }>(
      `select email_verified_at is not null as verified from public.profiles where id = $1`,
      [bob],
    );
    expect(rows[0].verified).toBe(true);
  });
});

describe("profiles RLS", () => {
  it("anon cannot read profiles", async () => {
    const msg = await rejects(as(db, { role: "anon" }, (tx) => tx.query(`select * from public.profiles`)));
    expect(msg).toMatch(/permission denied/);
  });

  it("a user sees only their own profile", async () => {
    const rows = await as(db, { role: "authenticated", userId: alice }, async (tx) =>
      (await tx.query<{ id: string }>(`select id from public.profiles`)).rows,
    );
    expect(rows.map((r) => r.id)).toEqual([alice]);
  });

  it("a super admin sees every profile", async () => {
    const count = await as(db, { role: "authenticated", userId: admin }, async (tx) =>
      (await tx.query<{ n: number }>(`select count(*)::int as n from public.profiles`)).rows[0].n,
    );
    expect(count).toBe(3);
  });

  it("a user can edit personal fields of their own profile", async () => {
    const bio = await as(db, { role: "authenticated", userId: alice }, async (tx) => {
      await tx.query(`update public.profiles set bio = 'Olive grower' where id = $1`, [alice]);
      return (await tx.query<{ bio: string }>(`select bio from public.profiles where id = $1`, [alice])).rows[0].bio;
    });
    expect(bio).toBe("Olive grower");
  });

  it("a user cannot change their own account status", async () => {
    const msg = await rejects(
      as(db, { role: "authenticated", userId: alice }, (tx) =>
        tx.query(`update public.profiles set account_status = 'active' where id = $1`, [alice]),
      ),
    );
    expect(msg).toMatch(/permission denied/);
  });

  it("a user cannot edit someone else's profile", async () => {
    const changed = await as(db, { role: "authenticated", userId: alice }, async (tx) => {
      const res = await tx.query(`update public.profiles set bio = 'hacked' where id = $1`, [bob]);
      return res.affectedRows;
    });
    expect(changed).toBe(0);
  });
});

describe("roles", () => {
  it("users cannot grant themselves roles directly", async () => {
    const msg = await rejects(
      as(db, { role: "authenticated", userId: alice }, (tx) =>
        tx.query(`insert into public.user_roles (user_id, role) values ($1, 'super_admin')`, [alice]),
      ),
    );
    expect(msg).toMatch(/permission denied/);
  });

  it("non-admins cannot call grant_super_admin", async () => {
    const msg = await rejects(
      as(db, { role: "authenticated", userId: alice }, (tx) =>
        tx.query(`select public.grant_super_admin($1)`, [alice]),
      ),
    );
    expect(msg).toMatch(/Only super administrators/);
  });

  it("a super admin can grant and the grant is audited", async () => {
    const result = await as(db, { role: "authenticated", userId: admin }, async (tx) => {
      await tx.query(`select public.grant_super_admin($1)`, [alice]);
      const isAdmin = (await tx.query<{ v: boolean }>(`select public.is_super_admin($1) as v`, [alice])).rows[0].v;
      const audits = (
        await tx.query<{ n: number }>(
          `select count(*)::int as n from public.audit_logs where action = 'role.granted' and entity_id = $1`,
          [alice],
        )
      ).rows[0].n;
      return { isAdmin, audits };
    });
    expect(result).toEqual({ isAdmin: true, audits: 1 });
  });

  it("the last super admin cannot be removed", async () => {
    const msg = await rejects(
      as(db, { role: "authenticated", userId: admin }, (tx) =>
        tx.query(`select public.revoke_super_admin($1)`, [admin]),
      ),
    );
    expect(msg).toMatch(/last super administrator/);
  });

  it("a suspended super admin loses admin rights", async () => {
    const isAdmin = await as(db, { role: "service_role" }, async (tx) => {
      await tx.query(
        `update public.profiles set account_status = 'suspended', suspended_reason = 'test' where id = $1`,
        [admin],
      );
      return (await tx.query<{ v: boolean }>(`select public.is_super_admin($1) as v`, [admin])).rows[0].v;
    });
    expect(isAdmin).toBe(false);
  });
});

describe("account status", () => {
  it("suspending requires a reason", async () => {
    const msg = await rejects(
      as(db, { role: "authenticated", userId: admin }, (tx) =>
        tx.query(`select public.set_account_status($1, 'suspended', null)`, [alice]),
      ),
    );
    expect(msg).toMatch(/reason is required/);
  });

  it("a super admin can suspend a user", async () => {
    const status = await as(db, { role: "authenticated", userId: admin }, async (tx) => {
      await tx.query(`select public.set_account_status($1, 'suspended', 'Spam votes')`, [alice]);
      return (await tx.query<{ s: string }>(`select account_status::text as s from public.profiles where id = $1`, [alice]))
        .rows[0].s;
    });
    expect(status).toBe("suspended");
  });
});

describe("notifications", () => {
  it("emit_notification creates an in-app notification + delivery, visible only to its owner", async () => {
    const { rows } = await db.query<{ id: string }>(
      `select public.emit_notification($1, 'system', 'Welcome', 'Hello') as id`,
      [alice],
    );
    expect(rows[0].id).toBeTruthy();

    const own = await as(db, { role: "authenticated", userId: alice }, async (tx) =>
      (await tx.query(`select id from public.notifications`)).rows.length,
    );
    const other = await as(db, { role: "authenticated", userId: bob }, async (tx) =>
      (await tx.query(`select id from public.notifications`)).rows.length,
    );
    expect(own).toBe(1);
    expect(other).toBe(0);
  });

  it("users cannot create notifications or call the emitter", async () => {
    const msg = await rejects(
      as(db, { role: "authenticated", userId: alice }, (tx) =>
        tx.query(`select public.emit_notification($1, 'system', 'x')`, [alice]),
      ),
    );
    expect(msg).toMatch(/permission denied/);
  });

  it("mark_notifications_read marks only the caller's notifications", async () => {
    const marked = await as(db, { role: "authenticated", userId: alice }, async (tx) =>
      (await tx.query<{ n: number }>(`select public.mark_notifications_read() as n`)).rows[0].n,
    );
    expect(marked).toBe(1);
  });

  it("respects a disabled in-app preference", async () => {
    await db.query(
      `insert into public.notification_preferences (user_id, type, channel, enabled) values ($1, 'system', 'in_app', false)`,
      [bob],
    );
    const { rows } = await db.query<{ id: string | null }>(
      `select public.emit_notification($1, 'system', 'Muted') as id`,
      [bob],
    );
    expect(rows[0].id).toBeNull();
  });
});

describe("platform settings", () => {
  it("anon reads only public settings", async () => {
    const keys = await as(db, { role: "anon" }, async (tx) =>
      (await tx.query<{ key: string }>(`select key from public.platform_settings order by key`)).rows.map((r) => r.key),
    );
    expect(keys).toEqual(["default_timezone", "maintenance_banner", "support_email"]);
  });

  it("regular users cannot change settings", async () => {
    // Writes go only through update_platform_setting (Phase 11), so a direct
    // update is denied outright rather than matching zero rows.
    const error = await rejects(
      as(db, { role: "authenticated", userId: bob }, (tx) =>
        tx.query(`update public.platform_settings set value = '"x"' where key = 'support_email'`),
      ),
    );
    expect(error).toMatch(/permission denied/);
  });
});
