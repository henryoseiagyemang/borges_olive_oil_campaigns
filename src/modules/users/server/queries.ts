import "server-only";
import { getServerSupabase } from "@/lib/supabase/server";

/** Platform-wide user KPIs. RLS limits full counts to super admins. */
export async function getUserStats() {
  const supabase = await getServerSupabase();
  const head = { count: "exact" as const, head: true };
  const [total, verified, suspended, admins] = await Promise.all([
    supabase.from("profiles").select("id", head).is("deleted_at", null),
    supabase.from("profiles").select("id", head).is("deleted_at", null).not("email_verified_at", "is", null),
    supabase.from("profiles").select("id", head).eq("account_status", "suspended"),
    supabase.from("user_roles").select("id", head).eq("role", "super_admin"),
  ]);
  for (const r of [total, verified, suspended, admins]) if (r.error) throw r.error;
  return {
    total: total.count ?? 0,
    verified: verified.count ?? 0,
    suspended: suspended.count ?? 0,
    superAdmins: admins.count ?? 0,
  };
}
