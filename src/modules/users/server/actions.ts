"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getServerSupabase } from "@/lib/supabase/server";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { fail, fromDb, ok, type Result } from "@/lib/errors";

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
