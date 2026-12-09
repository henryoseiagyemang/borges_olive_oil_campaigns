import { cn } from "@/lib/utils";

export type Tone = "neutral" | "info" | "success" | "warning" | "danger" | "brand";

const toneClass: Record<Tone, string> = {
  neutral: "bg-muted text-muted-foreground ring-border",
  info: "bg-sky-500/10 text-sky-800 ring-sky-500/25 dark:text-sky-300",
  success: "bg-brand-olive/12 text-brand-olive ring-brand-olive/25",
  warning: "bg-amber-500/12 text-amber-700 ring-amber-500/25 dark:text-amber-300",
  danger: "bg-destructive/10 text-destructive ring-destructive/25",
  brand: "bg-primary/10 text-primary ring-primary/25",
};

/** One colour language for every status enum in the app. */
export function StatusBadge({ tone, children, className }: { tone: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ring-1 ring-inset",
        toneClass[tone],
        className,
      )}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}
