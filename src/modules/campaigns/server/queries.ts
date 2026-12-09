import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { getServerSupabase } from "@/lib/supabase/server";

/** Campaigns the signed-in staff member can see (RLS: assigned campaigns, or all for super admins). */
export async function listStaffCampaigns() {
  const supabase = await getServerSupabase();
  const { data, error } = await supabase
    .from("campaigns")
    .select(
      "id, title, slug, status, topic, start_date, end_date, duration_weeks, registration_opens_at, registration_closes_at, thumbnail_path, created_at",
    )
    .is("deleted_at", null)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const getStaffCampaign = cache(async (id: string) => {
  if (!UUID.test(id)) notFound();
  const supabase = await getServerSupabase();
  const [campaign, settings, weeks] = await Promise.all([
    supabase.from("campaigns").select("*").eq("id", id).is("deleted_at", null).maybeSingle(),
    supabase.from("campaign_settings").select("*").eq("campaign_id", id).maybeSingle(),
    supabase.from("campaign_weeks").select("*").eq("campaign_id", id).order("week_number"),
  ]);
  if (campaign.error) throw campaign.error;
  if (!campaign.data) notFound();
  if (settings.error) throw settings.error;
  if (weeks.error) throw weeks.error;
  return { campaign: campaign.data, settings: settings.data!, weeks: weeks.data };
});

/** What the current user may do in this campaign (UI mirror of the DB checks). */
export const getCampaignPermissions = cache(async (id: string) => {
  const supabase = await getServerSupabase();
  const [admin, staff, voting, superAdmin] = await Promise.all([
    supabase.rpc("is_campaign_admin", { p_campaign: id }),
    supabase.rpc("is_campaign_staff", { p_campaign: id }),
    supabase.rpc("can_edit_voting", { p_campaign: id }),
    supabase.rpc("is_super_admin"),
  ]);
  return {
    isAdmin: Boolean(admin.data),
    isStaff: Boolean(staff.data),
    canEditVoting: Boolean(voting.data),
    isSuperAdmin: Boolean(superAdmin.data),
  };
});

export async function listCampaignStaff(id: string) {
  const supabase = await getServerSupabase();
  const { data, error } = await supabase.rpc("list_campaign_staff", { p_campaign: id });
  if (error) throw error;
  return data;
}
