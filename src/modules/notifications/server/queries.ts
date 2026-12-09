import "server-only";
import { getServerSupabase } from "@/lib/supabase/server";
import type { NotificationItem } from "../lib";

export async function listMyNotifications({ limit = 30, unreadOnly = false }: { limit?: number; unreadOnly?: boolean } = {}) {
  const supabase = await getServerSupabase();
  let query = supabase
    .from("notifications")
    .select("id, type, title, body, link, read_at, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (unreadOnly) query = query.is("read_at", null);
  const { data, error } = await query;
  if (error) throw error;
  return data as NotificationItem[];
}

export async function countMyUnread() {
  const supabase = await getServerSupabase();
  const { count, error } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .is("read_at", null);
  if (error) throw error;
  return count ?? 0;
}

/** Types the signed-in user has muted (in-app). */
export async function getMutedTypes() {
  const supabase = await getServerSupabase();
  const { data, error } = await supabase
    .from("notification_preferences")
    .select("type")
    .eq("channel", "in_app")
    .eq("enabled", false);
  if (error) throw error;
  return data.map((r) => r.type);
}
