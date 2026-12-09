import { NextResponse, type NextRequest } from "next/server";
import { getPublicSupabase } from "@/lib/supabase/public";

/**
 * Stable public URL for an approved entry's media: /media/{mediaId}[?v=thumb].
 *
 * Looks the file up as `anon` (only media of publicly visible, approved entries
 * resolve), then redirects to a short-lived signed URL. Pages can therefore be
 * cached indefinitely without embedding expiring links, and nothing that isn't
 * public can be reached through this route.
 */
const SIGNED_SECONDS = 60 * 60;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest, { params }: RouteContext<"/media/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) return new NextResponse("Not found", { status: 404 });
  const variant = request.nextUrl.searchParams.get("v") === "thumb" ? "thumb" : "full";

  const supabase = getPublicSupabase();
  const { data, error } = await supabase.rpc("public_media_object", { p_media: id }).maybeSingle();
  if (error || !data) return new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "public, max-age=60" } });

  const path = variant === "thumb" && data.thumbnail_path ? data.thumbnail_path : data.storage_path;
  const { data: signed } = await supabase.storage.from("submissions").createSignedUrl(path, SIGNED_SECONDS);
  if (!signed) return new NextResponse("Not found", { status: 404 });

  return NextResponse.redirect(signed.signedUrl, {
    status: 302,
    headers: {
      // Browsers and the CDN may reuse the redirect for most of the signed URL's lifetime.
      "Cache-Control": `public, max-age=${SIGNED_SECONDS - 600}, s-maxage=${SIGNED_SECONDS - 600}`,
    },
  });
}
