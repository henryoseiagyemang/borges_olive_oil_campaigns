import "server-only";
import { serverEnv } from "@/lib/env.server";

const TEST_SECRET_PREFIX = "1x0000000000000000000000000000000";
const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/**
 * Server-side Turnstile verification. Tokens are single-use and expire after
 * 5 minutes. With real keys we also require the `vote` action and our hostname
 * (Cloudflare's always-pass test keys don't report those).
 */
export async function verifyTurnstile(token: string, ip: string | null, expectedHost: string): Promise<boolean> {
  if (!token || token.length > 2048) return false;
  const secret = serverEnv().TURNSTILE_SECRET_KEY;
  const body = new URLSearchParams({ secret, response: token });
  if (ip) body.set("remoteip", ip);
  try {
    const res = await fetch(VERIFY_URL, { method: "POST", body, cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!res.ok) return false;
    const data = (await res.json()) as { success: boolean; action?: string; hostname?: string };
    if (!data.success) return false;
    if (secret.startsWith(TEST_SECRET_PREFIX)) return true;
    return data.action === "vote" && (!data.hostname || data.hostname === expectedHost);
  } catch {
    return false;
  }
}
