import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { getServerSupabase } from "@/lib/supabase/server";
import { safeNext } from "@/lib/format";

/**
 * Auth callback. Handles the Google OAuth (PKCE `code`) return, plus `token_hash`
 * links in case email links are enabled in future.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const next = safeNext(url.searchParams.get("next"));
  const loginWith = (error: string) =>
    NextResponse.redirect(new URL(`/login?error=${error}&next=${encodeURIComponent(next)}`, url.origin));

  // The provider reported an error (e.g. the user cancelled on Google's screen).
  const providerError = url.searchParams.get("error");
  if (providerError) return loginWith(providerError === "access_denied" ? "access_denied" : "oauth_failed");

  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const supabase = await getServerSupabase();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return loginWith("oauth_failed");
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (error) return loginWith("link_invalid");
  } else {
    return loginWith("link_invalid");
  }

  return NextResponse.redirect(new URL(next, url.origin));
}
