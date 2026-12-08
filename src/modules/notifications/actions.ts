"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getServerSupabase } from "@/lib/supabase/server";
import { fromDb, fromZod, ok, type Result } from "@/lib/errors";

const idsSchema = z.array(z.uuid()).max(200).optional();

export async function markNotificationsRead(ids?: string[]): Promise<Result<number>> {
  const parsed = idsSchema.safeParse(ids);
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await getServerSupabase();
  const { data, error } = await supabase.rpc("mark_notifications_read", { p_ids: parsed.data });
  if (error) return fromDb(error);
  revalidatePath("/portal", "layout");
  revalidatePath("/admin", "layout");
  return ok(data ?? 0);
}
