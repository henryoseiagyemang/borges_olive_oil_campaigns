import "server-only";
import { notFound } from "next/navigation";
import { getServerSupabase } from "@/lib/supabase/server";
import { AUDIT_PAGE_SIZE, USERS_PAGE_SIZE, type AuditFilters, type UserFilters } from "../schemas";

export async function listUsers(filters: UserFilters) {
  const supabase = await getServerSupabase();
  const { data, error } = await supabase.rpc("admin_list_users", {
    p_search: filters.q,
    p_role: filters.role,
    p_status: filters.status,
    p_limit: USERS_PAGE_SIZE,
    p_offset: (filters.page - 1) * USERS_PAGE_SIZE,
  });
  if (error) throw error;
  return { rows: data, total: Number(data[0]?.total ?? 0) };
}
export type UserRow = Awaited<ReturnType<typeof listUsers>>["rows"][number];

export type UserDetail = {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  avatar_path: string | null;
  bio: string | null;
  account_status: "active" | "suspended";
  suspended_reason: string | null;
  suspended_at: string | null;
  created_at: string;
  is_super_admin: boolean;
  super_admin_count: number;
  staff: {
    campaign_id: string;
    title: string;
    status: string;
    role: "campaign_admin" | "moderator";
    permissions: { can_edit_voting?: boolean };
    assigned_at: string;
  }[];
  participant: {
    id: string;
    participant_number: string;
    campaigns: { campaign_id: string; title: string; status: "active" | "disqualified" | "withdrawn" }[];
  } | null;
};

export async function getUserDetail(id: string): Promise<UserDetail> {
  const supabase = await getServerSupabase();
  const { data, error } = await supabase.rpc("admin_get_user", { p_user: id });
  if (error) {
    if (error.code === "P0002") notFound();
    throw error;
  }
  return data as unknown as UserDetail;
}

export async function listAuditLogs(filters: AuditFilters, limit = AUDIT_PAGE_SIZE) {
  const supabase = await getServerSupabase();
  const { data, error } = await supabase.rpc("list_audit_logs", {
    p_campaign: filters.campaign,
    p_action: filters.action,
    p_subject: filters.user,
    p_before: filters.before,
    p_before_id: filters.beforeId,
    p_limit: limit + 1, // one extra row tells us whether there's an older page
  });
  if (error) throw error;
  return { rows: data.slice(0, limit), hasMore: data.length > limit };
}
export type AuditRow = Awaited<ReturnType<typeof listAuditLogs>>["rows"][number];

/** Campaigns whose audit trail the caller may read (super admin: all). */
export async function listAuditCampaigns(isSuperAdmin: boolean, userId: string) {
  const supabase = await getServerSupabase();
  if (isSuperAdmin) {
    const { data, error } = await supabase.from("campaigns").select("id, title").is("deleted_at", null).order("title");
    if (error) throw error;
    return data;
  }
  const { data, error } = await supabase
    .from("campaign_admins")
    .select("campaigns(id, title, deleted_at)")
    .eq("user_id", userId)
    .eq("role", "campaign_admin");
  if (error) throw error;
  return data
    .map((r) => r.campaigns)
    .filter((c): c is NonNullable<typeof c> => Boolean(c) && !c!.deleted_at)
    .map(({ id, title }) => ({ id, title }))
    .sort((a, b) => a.title.localeCompare(b.title));
}

/** Platform settings with metadata, for the super-admin settings page. */
export async function getAdminSettings() {
  const supabase = await getServerSupabase();
  const { data, error } = await supabase
    .from("platform_settings")
    .select("key, value, is_public, description, updated_at, updated_by")
    .order("key");
  if (error) throw error;
  return data;
}

/** True when the caller administers at least one campaign (gates the audit log for non-super admins). */
export async function isCampaignAdminAnywhere(userId: string) {
  const supabase = await getServerSupabase();
  const { count, error } = await supabase
    .from("campaign_admins")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("role", "campaign_admin");
  if (error) throw error;
  return (count ?? 0) > 0;
}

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
