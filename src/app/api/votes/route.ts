import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { serverEnv } from "@/lib/env.server";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { getServerSupabase } from "@/lib/supabase/server";
import {
  DEVICE_COOKIE,
  DEVICE_COOKIE_MAX_AGE,
  clientIp,
  hashValue,
  networkOf,
  newDeviceId,
  readDevice,
  signDevice,
  voterKey,
} from "@/modules/voting/identity";
import { voteMessage, type VoteResponse } from "@/modules/voting/lib";
import { verifyTurnstile } from "@/modules/voting/server/turnstile";

const body = z.object({ submissionId: z.uuid(), token: z.string().min(1).max(2048) });

/**
 * Casts a vote. Voters don't need an account:
 *  1. verify Cloudflare Turnstile (bots),
 *  2. identify the voter by a signed device cookie (or their account if signed in),
 *  3. hash IP / network / user agent with a server-side salt,
 *  4. call cast_vote() with the service role; the database validates everything
 *     in one transaction and audits every attempt.
 */
export async function POST(request: NextRequest) {
  const env = serverEnv();
  const respond = (payload: VoteResponse, status = 200, deviceCookie?: string) => {
    const res = NextResponse.json(payload, { status, headers: { "Cache-Control": "no-store" } });
    if (deviceCookie) {
      res.cookies.set(DEVICE_COOKIE, deviceCookie, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: DEVICE_COOKIE_MAX_AGE,
      });
    }
    return res;
  };
  const fail = (code: string, status = 400) => respond({ ok: false, code, message: voteMessage(code), votes: null }, status);

  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("bad_request");

  const ip = clientIp(request.headers);
  if (!(await verifyTurnstile(parsed.data.token, ip, request.nextUrl.hostname))) return fail("captcha_failed", 403);

  // Device identity (issue a fresh signed cookie when missing or tampered with).
  let deviceId = readDevice(request.cookies.get(DEVICE_COOKIE)?.value, env.VOTE_DEVICE_SECRET);
  let setCookie: string | undefined;
  if (!deviceId) {
    deviceId = newDeviceId();
    setCookie = signDevice(deviceId, env.VOTE_DEVICE_SECRET);
  }

  // Signed-in users vote as themselves (self-vote and participant rules apply).
  const supabase = await getServerSupabase();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub ?? null;

  const salt = env.VOTE_HASH_SALT;
  // cast_vote accepts SQL nulls for these (anonymous voter / unknown IP); generated types mark them required.
  const none = null as unknown as string;
  const { data, error } = await getAdminSupabase().rpc("cast_vote", {
    p_voter_key: voterKey({ userId, deviceId, salt }),
    p_voter_user: userId ?? none,
    p_submission: parsed.data.submissionId,
    p_ip_hash: ip ? hashValue(salt, "ip", ip) : none,
    p_ip_net_hash: ip ? hashValue(salt, "net", networkOf(ip)) : none,
    p_ua_hash: hashValue(salt, "ua", request.headers.get("user-agent") ?? ""),
  });
  if (error || !data) return fail("bad_request", 500);

  const result = data as { ok: boolean; code: string; votes?: number | null };
  return respond(
    { ok: result.ok, code: result.code, message: voteMessage(result.code), votes: result.votes ?? null },
    result.ok ? 200 : result.code === "rate_limited" ? 429 : 409,
    setCookie,
  );
}
