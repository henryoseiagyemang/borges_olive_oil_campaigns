"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { getServerSupabase } from "@/lib/supabase/server";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { fail, fromDb, fromZod, ok, type Result } from "@/lib/errors";
import { PLATFORM_SETTINGS_TAG } from "@/lib/platform-settings";
import { SETTING_KEYS, settingsSchema } from "../schemas";

const input = z.object({
  userId: z.uuid(),
  status: z.enum(["active", "suspended"]),
  reason: z.string().trim().max(500).optional(),
});

/**
 * Suspends or reinstates an account (super admin only).
 * 1. The database RPC enforces the permission, records the reason and audits it.
 * 2. Only then does the service-role Auth API ban (or unban) the login, which
 *    revokes refresh tokens so an open session can't keep acting.
 */
export async function setAccountStatus(raw: unknown): Promise<Result> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return fail("invalid", "Invalid request.");
  const { userId, status, reason } = parsed.data;
  if (status === "suspended" && (!reason || reason.length < 3)) {
    return fail("validation_error", "Give a short reason for the suspension.");
  }

  const supabase = await getServerSupabase();
  const { error } = await supabase.rpc("set_account_status", {
    p_user: userId,
    p_status: status,
    p_reason: reason ?? undefined,
  });
  if (error) return fromDb(error);

  const { error: banError } = await getAdminSupabase().auth.admin.updateUserById(userId, {
    ban_duration: status === "suspended" ? "876000h" : "none",
  });
  if (banError) {
    return fail(
      "partial",
      "The account status was saved, but signing them out failed. They can't vote, submit or join; try again to block sign-in.",
    );
  }

  revalidatePath("/admin", "layout");
  return ok(undefined);
}

/**
 * Grants or revokes the global super admin role. Roles are read from the
 * database on every request, so the change applies on the person's next page.
 */
export async function setSuperAdmin(raw: unknown): Promise<Result> {
  const parsed = z.object({ userId: z.uuid(), grant: z.boolean() }).safeParse(raw);
  if (!parsed.success) return fail("invalid", "Invalid request.");
  const { userId, grant } = parsed.data;
  const supabase = await getServerSupabase();
  const { error } = await supabase.rpc(grant ? "grant_super_admin" : "revoke_super_admin", { p_user: userId });
  if (error) return fromDb(error);
  revalidatePath("/admin", "layout");
  return ok(undefined);
}

/** Saves the editable platform settings; each changed key is validated and audited in the database. */
export async function savePlatformSettings(raw: unknown): Promise<Result> {
  const parsed = settingsSchema.safeParse(raw);
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await getServerSupabase();
  for (const key of SETTING_KEYS) {
    const value = parsed.data[key];
    const { error } = await supabase.rpc("update_platform_setting", {
      p_key: key,
      p_value: key === "maintenance_banner" && !value ? null : value,
    });
    if (error) {
      const result = fromDb(error);
      if (!result.ok && result.error.code === "rule_violation") {
        return fail("validation_error", result.error.message, { [key]: [result.error.message] });
      }
      return result;
    }
  }
  updateTag(PLATFORM_SETTINGS_TAG);
  revalidatePath("/admin/settings");
  return ok(undefined);
}
