import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { getServerSupabase } from "@/lib/supabase/server";
import type { Tables } from "@/types/database";

export type SessionUser = {
  id: string;
  email: string;
  emailVerified: boolean;
  profile: Tables<"profiles">;
  isSuperAdmin: boolean;
  isStaff: boolean;
};

/**
 * Resolves the signed-in user for this request (deduplicated with React cache).
 * The JWT is verified via getClaims(); profile and roles are read from the
 * database, never from client-supplied data.
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await getServerSupabase();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId) return null;

  const [{ data: profile }, { data: isSuperAdmin }, { data: isStaff }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
    supabase.rpc("is_super_admin"),
    supabase.rpc("is_staff"),
  ]);
  if (!profile || profile.deleted_at) return null;

  return {
    id: userId,
    email: profile.email,
    emailVerified: Boolean(profile.email_verified_at),
    profile,
    isSuperAdmin: Boolean(isSuperAdmin),
    isStaff: Boolean(isStaff),
  };
});

export async function requireUser(next?: string): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  return user;
}

export async function requireStaff(): Promise<SessionUser> {
  const user = await requireUser("/admin");
  if (!user.isStaff || user.profile.account_status !== "active") redirect("/portal?denied=admin");
  return user;
}

export async function requireSuperAdmin(): Promise<SessionUser> {
  const user = await requireStaff();
  if (!user.isSuperAdmin) redirect("/admin?denied=super_admin");
  return user;
}
