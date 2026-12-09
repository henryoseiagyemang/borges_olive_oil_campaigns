import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type Db } from "./harness";

/**
 * Catalogue-level security invariants over the whole schema after every
 * migration. A new table, function or grant that breaks one of these must be
 * reviewed (and, if intended, added to an allowlist here).
 */
let db: Db;

/**
 * Security-definer functions anonymous visitors may call: public read models
 * and storage-policy helpers. (Invoker-rights helpers such as try_uuid run with
 * the caller's own rights, so they aren't listed.)
 */
const ANON_ALLOWED = [
  "can_read_submission_object",
  "can_see_vote_totals",
  "can_upload_submission_object",
  "overall_leaderboard",
  "public_entry",
  "public_gallery",
  "public_media_object",
  "public_participant",
  "submission_is_public",
  "week_leaderboard",
].sort();

beforeAll(async () => {
  db = await createTestDb();
}, 180_000);

const rows = async <T>(sql: string) => (await db.query<T>(sql)).rows;

describe("schema security invariants", () => {
  it("enables RLS on every public table", async () => {
    const off = await rows<{ relname: string }>(`
      select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity`);
    expect(off).toEqual([]);
  });

  it("pins search_path on every security definer function", async () => {
    const unpinned = await rows<{ proname: string }>(`
      select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.prosecdef
         and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')`);
    expect(unpinned).toEqual([]);
  });

  it("lets anon execute only the reviewed public functions", async () => {
    const anon = await rows<{ proname: string }>(`
      select distinct p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')
       order by 1`);
    expect(anon.map((r) => r.proname)).toEqual(ANON_ALLOWED);
  });

  it("exposes no trigger functions to API roles", async () => {
    const exposed = await rows<{ proname: string }>(`
      select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.prorettype = 'trigger'::regtype
         and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))`);
    expect(exposed).toEqual([]);
  });

  it("gives anon no write privileges on any public table", async () => {
    const writable = await rows<{ table_name: string; privilege_type: string }>(`
      select table_name, privilege_type from information_schema.role_table_grants
       where grantee = 'anon' and table_schema = 'public'
         and privilege_type in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE')`);
    expect(writable).toEqual([]);
  });

  it("keeps derived and internal tables read-only for signed-in users", async () => {
    const writable = await rows<{ table_name: string; privilege_type: string }>(`
      select table_name, privilege_type from information_schema.role_table_grants
       where grantee = 'authenticated' and table_schema = 'public'
         and privilege_type in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE')
         and table_name in ('votes', 'vote_audit_logs', 'participant_week_tallies', 'leaderboard_snapshots',
                            'audit_logs', 'user_roles', 'campaign_admins', 'platform_settings',
                            'moderation_logs', 'scheduler_events', 'rate_limit_hits', 'media_exports')
       order by 1, 2`);
    expect(writable).toEqual([]);
  });

  it("keeps entries and exports in private buckets", async () => {
    // avatars and campaign-assets are public by design (shown on public pages).
    const buckets = await rows<{ id: string; public: boolean }>(`select id, public from storage.buckets order by id`);
    expect(buckets).toEqual([
      { id: "avatars", public: true },
      { id: "campaign-assets", public: true },
      { id: "exports", public: false },
      { id: "submissions", public: false },
    ]);
  });
});

describe("anonymous read surface", () => {
  it("limits anon SELECT to tables whose RLS policies expose only public rows", async () => {
    const readable = await rows<{ table_name: string }>(`
      select distinct table_name from information_schema.role_table_grants
       where grantee = 'anon' and table_schema = 'public' and privilege_type = 'SELECT'
       order by 1`);
    // Each of these has an anon policy limited to published/approved rows (or
    // is_public settings); the per-module tests check the row filtering.
    expect(readable.map((r) => r.table_name)).toEqual([
      "campaign_settings",
      "campaign_weeks",
      "campaigns",
      "participant_week_tallies",
      "platform_settings",
      "submission_media",
      "submissions",
    ]);
  });
});
