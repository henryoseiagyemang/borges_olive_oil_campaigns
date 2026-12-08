import { format, formatDistanceToNowStrict } from "date-fns";

export const formatDate = (iso: string | Date, pattern = "d MMM yyyy") => format(new Date(iso), pattern);
export const formatDateTime = (iso: string | Date) => format(new Date(iso), "d MMM yyyy, HH:mm");
export const timeAgo = (iso: string | Date) => `${formatDistanceToNowStrict(new Date(iso))} ago`;
export const formatNumber = (n: number) => new Intl.NumberFormat("en").format(n);

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}

/** Only allow same-site relative redirects (prevents open redirects via ?next=). */
export function safeNext(next: string | null | undefined, fallback = "/portal") {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
