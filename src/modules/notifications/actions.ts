"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getServerSupabase } from "@/lib/supabase/server";
import { fromDb, fromZod, ok, type Result } from "@/lib/errors";
import { CONFIGURABLE_TYPES, type NotificationItem } from "./lib";
import { listMyNotifications } from "./server/queries";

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

/** Latest notifications for the bell dropdown. */
export async function loadRecentNotifications(): Promise<NotificationItem[]> {
  return listMyNotifications({ limit: 8 });
}

const prefsSchema = z.array(z.enum(CONFIGURABLE_TYPES as [string, ...string[]])).max(20);

export async function saveNotificationPreferences(muted: unknown): Promise<Result> {
  const parsed = prefsSchema.safeParse(muted);
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await getServerSupabase();
  const { error } = await supabase.rpc("set_notification_preferences", { p_disabled: parsed.data });
  if (error) return fromDb(error);
  revalidatePath("/portal/notifications", "layout");
  return ok(undefined);
}
