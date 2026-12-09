import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * Borges mark. The supplied asset is a JPG on its yellow field, so it is always
 * presented as a rounded yellow tile (never on a contrasting background).
 * Replace /brand/borges-logo.jpg with an SVG when available.
 */
export function BorgesLogo({
  size = 40,
  withWordmark = true,
  href = "/",
  className,
  onBrand = false,
}: {
  /** Set when rendered on the Borges yellow field (forces dark ink in both themes). */
  onBrand?: boolean;
  size?: number;
  withWordmark?: boolean;
  href?: string | null;
  className?: string;
}) {
  const mark = (
    <span className={cn("inline-flex items-center gap-3", className)}>
      <span
        className="relative overflow-hidden rounded-xl bg-brand-yellow shadow-sm ring-1 ring-black/5"
        style={{ width: size, height: size }}
      >
        <Image src="/brand/borges-logo.jpg" alt={withWordmark ? "" : "Borges"} fill sizes={`${size}px`} className="object-cover" priority />
      </span>
      {withWordmark && (
        <span className={cn("flex flex-col leading-none", onBrand && "text-brand-ink")}>
          <span className="font-display text-lg font-semibold tracking-tight">Borges</span>
          <span className={cn("text-[0.65rem] font-medium tracking-[0.18em] uppercase", onBrand ? "text-brand-ink/70" : "text-muted-foreground")}>
            Campaigns
          </span>
        </span>
      )}
    </span>
  );
  if (!href) return mark;
  return (
    // With the wordmark, the visible text names the link (so voice control users
    // can say what they see); the logo image is then decorative.
    <Link href={href} aria-label={withWordmark ? undefined : "Borges Campaigns home"} className="rounded-xl focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
      {mark}
    </Link>
  );
}

/** Olive-sprig divider, echoing the leaves on the logo. */
export function OliveDivider({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-3 text-brand-olive", className)} aria-hidden>
      <span className="h-px flex-1 bg-current/25" />
      <svg width="40" height="14" viewBox="0 0 40 14" fill="none">
        <path d="M2 7h36" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        <ellipse cx="12" cy="4.2" rx="4.2" ry="1.9" transform="rotate(-24 12 4.2)" fill="currentColor" />
        <ellipse cx="20" cy="9.8" rx="4.2" ry="1.9" transform="rotate(24 20 9.8)" fill="currentColor" />
        <ellipse cx="28" cy="4.2" rx="4.2" ry="1.9" transform="rotate(-24 28 4.2)" fill="currentColor" />
      </svg>
      <span className="h-px flex-1 bg-current/25" />
    </div>
  );
}
