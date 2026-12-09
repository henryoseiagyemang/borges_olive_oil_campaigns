import "server-only";
import { notFound } from "next/navigation";
import { getServerSupabase } from "@/lib/supabase/server";
import { isRegistrationOpen } from "@/modules/campaigns/lib";
import type { MediaItem, SignedMedia, SubmissionStatus } from "../lib";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SIGNED_URL_SECONDS = 60 * 60;

/**
 * Signs private media paths for display (1 hour). Uses the caller's session,
 * so storage RLS decides: owner, campaign staff, or approved (public) entries.
 */
export async function signMedia(items: MediaItem[]): Promise<SignedMedia[]> {
  if (items.length === 0) return [];
  const supabase = await getServerSupabase();
  const paths = items.flatMap((m) => [m.storage_path, ...(m.thumbnail_path ? [m.thumbnail_path] : [])]);
  const { data } = await supabase.storage.from("submissions").createSignedUrls(paths, SIGNED_URL_SECONDS);
  const byPath = new Map((data ?? []).map((d) => [d.path, d.signedUrl]));
  return items.map((m) => ({
    ...m,
    url: byPath.get(m.storage_path) ?? null,
    thumbUrl: m.thumbnail_path ? (byPath.get(m.thumbnail_path) ?? null) : null,
  }));
}

/** Weeks the signed-in participant can enter now (or has an extension for), with any existing entry. */
export async function listSubmittableWeeks() {
  const supabase = await getServerSupabase();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return [];
  const { data: participant } = await supabase.from("participants").select("id").eq("user_id", claims.claims.sub).maybeSingle();
  if (!participant) return [];

  const { data, error } = await supabase
    .from("campaign_participants")
    .select(
      `id, status,
       campaigns!inner(id, title, slug, status, timezone, registration_opens_at, registration_closes_at,
         campaign_weeks(id, week_number, theme_title, theme_description, status, submission_opens_at, submission_deadline,
           allowed_media, max_images, max_videos, max_video_seconds)),
       submissions(id, campaign_week_id, status, title, deleted_at),
       submission_exceptions(campaign_week_id, expires_at)`,
    )
    .eq("participant_id", participant.id)
    .eq("status", "active");
  if (error) throw error;

  const now = Date.now();
  return data.flatMap((cp) => {
    const c = cp.campaigns;
    if (!["upcoming", "active"].includes(c.status)) return [];
    return c.campaign_weeks
      .filter((w) => {
        const inWindow =
          w.status !== "draft" &&
          new Date(w.submission_opens_at).getTime() <= now &&
          new Date(w.submission_deadline).getTime() > now;
        const extended = cp.submission_exceptions.some(
          (e) => e.campaign_week_id === w.id && new Date(e.expires_at).getTime() > now,
        );
        return inWindow || extended;
      })
      .map((w) => {
        const extension = cp.submission_exceptions.find((e) => e.campaign_week_id === w.id);
        return {
          campaign: { id: c.id, title: c.title, slug: c.slug, timezone: c.timezone, registrationOpen: isRegistrationOpen(c) },
          week: w,
          deadline: extension && new Date(extension.expires_at) > new Date(w.submission_deadline) ? extension.expires_at : w.submission_deadline,
          entry: cp.submissions.find((s) => s.campaign_week_id === w.id && !s.deleted_at) ?? null,
        };
      });
  });
}

export async function listMySubmissions() {
  const supabase = await getServerSupabase();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return [];
  const { data, error } = await supabase
    .from("submissions")
    .select(
      `id, title, status, rejection_reason, submitted_at, updated_at,
       campaigns(title, slug), campaign_weeks(week_number, theme_title),
       submission_media(id, kind, storage_path, thumbnail_path, mime_type, size_bytes, duration_seconds, width, height),
       campaign_participants!inner(participants!inner(user_id))`,
    )
    .eq("campaign_participants.participants.user_id", claims.claims.sub)
    .is("deleted_at", null)
    .order("updated_at", { ascending: false });
  if (error) throw error;
  const covers = await signMedia(
    data.flatMap((s) => {
      const first = s.submission_media[0];
      return first ? [first as MediaItem] : [];
    }),
  );
  const coverById = new Map(covers.map((m) => [m.id, m]));
  return data.map((s) => ({
    ...s,
    cover: s.submission_media[0] ? (coverById.get(s.submission_media[0].id) ?? null) : null,
    mediaCount: s.submission_media.length,
  }));
}

/** The participant's own entry with everything the editor needs. */
export async function getMyEntry(id: string) {
  if (!UUID.test(id)) notFound();
  const supabase = await getServerSupabase();
  const { data: entry, error } = await supabase
    .from("submissions")
    .select(
      `id, title, caption, status, rejection_reason, submitted_at, campaign_id, campaign_week_id, campaign_participant_id,
       campaigns(title, slug, timezone),
       campaign_weeks(id, week_number, theme_title, theme_description, theme_instructions, submission_deadline,
         allowed_media, max_images, max_videos, max_file_size_mb, max_video_seconds),
       submission_media(id, kind, storage_path, thumbnail_path, mime_type, size_bytes, duration_seconds, width, height, sort_order),
       moderation_logs(id, to_status, reason, created_at)`,
    )
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw error;
  if (!entry) notFound();

  const [{ data: canSubmit }, media] = await Promise.all([
    supabase.rpc("can_submit_for_week", {
      p_week: entry.campaign_week_id,
      p_campaign_participant: entry.campaign_participant_id,
    }),
    signMedia([...entry.submission_media].sort((a, b) => a.sort_order - b.sort_order) as MediaItem[]),
  ]);
  return {
    ...entry,
    media,
    windowOpen: Boolean(canSubmit),
    history: [...entry.moderation_logs].sort((a, b) => b.created_at.localeCompare(a.created_at)),
  };
}

export async function getModerationQueue({
  campaign,
  status,
  page,
}: {
  campaign?: string;
  status?: SubmissionStatus;
  page: number;
}) {
  const pageSize = 12;
  const supabase = await getServerSupabase();
  const { data, error } = await supabase.rpc("moderation_queue", {
    p_campaign: campaign,
    p_status: status,
    p_limit: pageSize,
    p_offset: (page - 1) * pageSize,
  });
  if (error) throw error;
  const signed = await signMedia(data.flatMap((row) => row.media as unknown as MediaItem[]));
  const byId = new Map(signed.map((m) => [m.id, m]));
  return {
    pageSize,
    total: data[0]?.total_count ?? 0,
    rows: data.map((row) => ({
      ...row,
      media: (row.media as unknown as MediaItem[]).map((m) => byId.get(m.id) ?? { ...m, url: null, thumbUrl: null }),
    })),
  };
}

export async function countPendingReviews() {
  const supabase = await getServerSupabase();
  const { count } = await supabase
    .from("submissions")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending_review")
    .is("deleted_at", null);
  return count ?? 0;
}
