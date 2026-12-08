import "server-only";
import { getServerSupabase } from "@/lib/supabase/server";

export async function listMyNotifications({ limit = 30 }: { limit?: number } = {}) {
  const supabase = await getServerSupabase();
  const { data, error } = await supabase
    .from("notifications")
    .select("id, type, title, body, link, read_at, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data;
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
