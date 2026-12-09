import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Anonymous voter identity primitives (server only; pure so they're unit-testable).
 *
 * - Device ID: 32 random bytes in a cookie, signed with HMAC so it can't be forged
 *   or enumerated. Only a salted hash of it ever reaches the database.
 * - IP, network (/24 or /48) and user agent are stored only as salted hashes.
 */

export const DEVICE_COOKIE = "bv_device";
export const DEVICE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

const hmac = (secret: string, value: string) => createHmac("sha256", secret).update(value).digest("hex");

export function newDeviceId() {
  return randomBytes(32).toString("hex");
}

export function signDevice(id: string, secret: string) {
  return `${id}.${hmac(secret, `device:${id}`)}`;
}

/** Returns the device ID when the cookie is well-formed and correctly signed, otherwise null. */
export function readDevice(cookie: string | undefined, secret: string): string | null {
  if (!cookie) return null;
  const [id, sig] = cookie.split(".");
  if (!id || !sig || !/^[0-9a-f]{64}$/.test(id) || !/^[0-9a-f]{64}$/.test(sig)) return null;
  const expected = Buffer.from(hmac(secret, `device:${id}`), "hex");
  const given = Buffer.from(sig, "hex");
  return expected.length === given.length && timingSafeEqual(expected, given) ? id : null;
}

export const hashValue = (salt: string, kind: string, value: string) => hmac(salt, `${kind}:${value}`);

/** Voter key stored with each vote: the account for signed-in voters, otherwise the hashed device. */
export function voterKey({ userId, deviceId, salt }: { userId?: string | null; deviceId: string; salt: string }) {
  return userId ? `u:${userId}` : `d:${hashValue(salt, "device", deviceId)}`;
}

/** Client IP from proxy headers (Vercel sets x-forwarded-for / x-real-ip). */
export function clientIp(headers: Headers): string | null {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || null;
}

/** The IP's network: IPv4 /24 or IPv6 /48. Groups devices on the same connection. */
export function networkOf(ip: string): string {
  const v4 = ip.match(/^(?:::ffff:)?(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.\d{1,3}$/i);
  if (v4) return `${v4[1]}.${v4[2]}.${v4[3]}.0/24`;
  const lower = ip.toLowerCase().split("%")[0];
  const [head, tail = ""] = lower.split("::");
  const headParts = head ? head.split(":") : [];
  const tailParts = lower.includes("::") && tail ? tail.split(":") : [];
  const missing = 8 - headParts.length - tailParts.length;
  const groups = lower.includes("::") ? [...headParts, ...Array(Math.max(missing, 0)).fill("0"), ...tailParts] : headParts;
  return `${groups.slice(0, 3).map((g) => (g || "0").replace(/^0+(?=.)/, "")).join(":")}::/48`;
}
