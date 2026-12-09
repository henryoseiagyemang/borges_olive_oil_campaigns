import { ArrowDown, ArrowUp, Minus } from "lucide-react";

/** ▲/▼ versus the ranking about an hour ago. Nothing is shown before the first snapshot. */
export function Movement({ current, previous }: { current: number; previous: number | null }) {
  if (previous === null) return <span className="sr-only">No change data yet</span>;
  const delta = previous - current;
  if (delta === 0)
    return (
      <span className="inline-flex items-center text-muted-foreground" title="No change in the last hour">
        <Minus className="size-3.5" />
        <span className="sr-only">No change</span>
      </span>
    );
  const up = delta > 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-xs font-semibold tabular ${up ? "text-brand-olive" : "text-destructive"}`}
      title={`${up ? "Up" : "Down"} ${Math.abs(delta)} since the last hourly update`}
    >
      {up ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" />}
      {Math.abs(delta)}
      <span className="sr-only">{up ? "places up" : "places down"}</span>
    </span>
  );
}
