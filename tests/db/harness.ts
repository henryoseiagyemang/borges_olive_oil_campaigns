/**
 * Database test harness.
 *
 * Boots an in-process Postgres (PGlite), installs a minimal stand-in for the
 * parts of Supabase our migrations depend on (auth schema, auth.uid(), API
 * roles and their default grants, storage schema), then applies every file in
 * supabase/migrations in order. Tests switch roles/JWT claims to exercise RLS
 * exactly as PostgREST would.
 *
 * This lets the full migration + RLS suite run in CI and on machines without
 * Docker. The same migrations are applied unchanged to the real Supabase stack.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { citext } from "@electric-sql/pglite/contrib/citext";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const MIGRATIONS_DIR = join(process.cwd(), "supabase", "migrations");

const SUPABASE_STUB = /* sql */ `
  create schema if not exists auth;
  create schema if not exists extensions;
  create schema if not exists storage;

  do $$ begin
    create role anon nologin noinherit;
    create role authenticated nologin noinherit;
    create role service_role nologin noinherit bypassrls;
  exception when duplicate_object then null; end $$;

  grant usage on schema public, auth, extensions, storage to anon, authenticated, service_role;

  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text not null,
    raw_user_meta_data jsonb not null default '{}'::jsonb,
    email_confirmed_at timestamptz,
    created_at timestamptz not null default now()
  );

  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  create function auth.role() returns text language sql stable as $$
    select nullif(current_setting('request.jwt.claim.role', true), '')
  $$;
  grant execute on all functions in schema auth to anon, authenticated, service_role;

  -- Supabase grants API roles broad privileges on new public objects by default;
  -- RLS and explicit revokes in migrations narrow them. Mirror that here.
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;

  -- Minimal storage schema (buckets + objects) for storage policies.
  create table storage.buckets (
    id text primary key,
    name text not null,
    public boolean default false,
    file_size_limit bigint,
    allowed_mime_types text[]
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets (id),
    name text not null,
    owner uuid,
    metadata jsonb,
    created_at timestamptz default now()
  );
  alter table storage.objects enable row level security;
  grant all on storage.objects, storage.buckets to anon, authenticated, service_role;
  create function storage.foldername(name text) returns text[] language sql immutable as $$
    select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1]
  $$;
  create function storage.extension(name text) returns text language sql immutable as $$
    select lower(split_part(name, '.', array_length(string_to_array(name, '.'), 1)))
  $$;
  grant execute on all functions in schema storage to anon, authenticated, service_role;
`;

export type Db = PGlite;

export async function createTestDb(): Promise<Db> {
  const db = await PGlite.create({ extensions: { citext, pg_trgm, pgcrypto } });
  await db.exec(SUPABASE_STUB);

  const files = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files) {
    const sql = readFileSync(join(MIGRATIONS_DIR, file), "utf8");
    try {
      await db.exec(sql);
    } catch (error) {
      throw new Error(`Migration ${file} failed: ${(error as Error).message}`);
    }
  }
  return db;
}

type Role = "anon" | "authenticated" | "service_role";
type Executor = Pick<Transaction, "query" | "exec">;

/**
 * Runs `fn` inside a transaction as the given API role / user, then rolls back,
 * so each assertion starts from the same committed state.
 */
export async function as<T>(
  db: Db,
  who: { role: Role; userId?: string },
  fn: (tx: Executor) => Promise<T>,
): Promise<T> {
  let result: T | undefined;
  let failure: unknown;
  await db
    .transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [who.userId ?? ""]);
      await tx.query(`select set_config('request.jwt.claim.role', $1, true)`, [who.role]);
      await tx.exec(`set local role ${who.role}`);
      try {
        result = await fn(tx);
      } catch (error) {
        failure = error;
      }
      await tx.rollback();
    })
    .catch(() => undefined);
  if (failure) throw failure;
  return result as T;
}

/** Same as `as`, but commits (for fixtures created through RPCs). */
export async function asCommit<T>(
  db: Db,
  who: { role: Role; userId?: string },
  fn: (tx: Executor) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [who.userId ?? ""]);
    await tx.query(`select set_config('request.jwt.claim.role', $1, true)`, [who.role]);
    await tx.exec(`set local role ${who.role}`);
    return fn(tx);
  });
}

/** Creates an auth user (and, via trigger, a profile). Runs as superuser. */
export async function createUser(
  db: Db,
  opts: { email: string; fullName?: string; verified?: boolean },
): Promise<string> {
  const res = await db.query<{ id: string }>(
    `insert into auth.users (email, raw_user_meta_data, email_confirmed_at)
     values ($1, jsonb_build_object('full_name', $2::text), case when $3 then now() end)
     returning id`,
    [opts.email, opts.fullName ?? opts.email.split("@")[0], opts.verified ?? true],
  );
  return res.rows[0].id;
}

export async function makeSuperAdmin(db: Db, userId: string) {
  await db.query(`insert into public.user_roles (user_id, role) values ($1, 'super_admin')`, [userId]);
}

/** Expects the promise to reject; returns the error message. */
export async function rejects(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error("Expected the operation to fail, but it succeeded");
}
