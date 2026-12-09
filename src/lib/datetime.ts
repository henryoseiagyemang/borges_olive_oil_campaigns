/**
 * Date-time helpers shared by server and client.
 *
 * Admin forms use <input type="datetime-local">, whose values ("2026-12-10T09:00")
 * have no time zone. They're interpreted in the admin's browser and converted to
 * ISO-8601 UTC on the client before being sent to the server, so the server never
 * has to guess a zone.
 */

const LOCAL_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export const isLocalDateTime = (v: string) => LOCAL_RE.test(v) && !Number.isNaN(new Date(v).getTime());

/** ISO (UTC) → "YYYY-MM-DDTHH:mm" in the browser's zone. Client only. */
export function isoToLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "YYYY-MM-DDTHH:mm" (browser zone) → ISO UTC. Client only. */
export function localInputToIso(local: string): string {
  return new Date(local).toISOString();
}

/** Formats an ISO timestamp in a given IANA time zone (safe on the server). */
export function formatInZone(
  iso: string,
  timeZone = "UTC",
  options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" },
) {
  try {
    return new Intl.DateTimeFormat("en-GB", { ...options, timeZone }).format(new Date(iso));
  } catch {
    return new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" }).format(new Date(iso));
  }
}

export const formatDayInZone = (iso: string, tz?: string) =>
  formatInZone(iso, tz, { weekday: "short", day: "numeric", month: "short" });

export const formatDateTimeInZone = (iso: string, tz?: string) =>
  formatInZone(iso, tz, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** "12 – 18 Jan 2027" style range. */
export function formatRangeInZone(startIso: string, endIso: string, tz?: string) {
  return `${formatInZone(startIso, tz, { day: "numeric", month: "short" })} – ${formatInZone(endIso, tz)}`;
}
