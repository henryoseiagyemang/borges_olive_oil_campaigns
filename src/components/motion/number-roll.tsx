import { cn } from "@/lib/utils";

/**
 * A number whose changed digits roll into place (CSS only). Digits are keyed by
 * their position from the right plus their value, so only the digits that
 * changed remount and play the roll; the rest stay still. Screen readers get
 * the plain number.
 */
export function NumberRoll({
  value,
  format = (n) => String(n),
  animate = false,
  className,
}: {
  value: number;
  format?: (n: number) => string;
  /** Only roll when the caller knows the number just changed (not on page load). */
  animate?: boolean;
  className?: string;
}) {
  const text = format(value);
  const chars = [...text];
  return (
    <span className={cn("relative inline-flex overflow-hidden tabular", className)}>
      <span className="sr-only">{text}</span>
      <span aria-hidden className="inline-flex">
        {chars.map((ch, i) => {
          const pos = chars.length - i;
          return (
            <span key={`${pos}-${ch}`} className={cn("inline-block", animate && /\d/.test(ch) && "animate-roll-in")}>
              {ch}
            </span>
          );
        })}
      </span>
    </span>
  );
}
