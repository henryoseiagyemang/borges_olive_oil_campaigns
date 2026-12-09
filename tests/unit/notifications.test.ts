import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CONFIGURABLE_TYPES, NOTIFICATION_TYPES } from "@/modules/notifications/lib";

const migrations = readdirSync(join(process.cwd(), "supabase/migrations"))
  .sort()
  .map((f) => readFileSync(join(process.cwd(), "supabase/migrations", f), "utf8"))
  .join("\n");

describe("notification types", () => {
  it("the UI catalogue covers exactly the types allowed by the notifications table", () => {
    const check = migrations.match(/type\s+text not null check \(type in \(([\s\S]*?)\)\)/)![1];
    const dbTypes = [...check.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]).sort();
    expect(Object.keys(NOTIFICATION_TYPES).sort()).toEqual(dbTypes);
  });

  it("settings offer the same types the preferences function saves", () => {
    const fn = migrations.slice(migrations.lastIndexOf("create or replace function public.set_notification_preferences"));
    const list = fn.match(/v_types text\[\] := array\[([\s\S]*?)\];/)![1];
    const sqlTypes = [...list.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]).sort();
    expect([...CONFIGURABLE_TYPES].sort()).toEqual(sqlTypes);
  });
});
