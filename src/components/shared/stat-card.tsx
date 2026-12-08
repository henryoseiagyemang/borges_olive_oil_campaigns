import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/format";

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
}: {
  label: string;
  value: number;
  hint?: string;
  icon: LucideIcon;
  tone?: "default" | "red" | "olive" | "yellow";
}) {
  const toneClass = {
    default: "bg-muted text-foreground",
    red: "bg-primary/10 text-primary",
    olive: "bg-brand-olive/12 text-brand-olive",
    yellow: "bg-brand-yellow/25 text-brand-ink dark:text-brand-yellow",
  }[tone];
  return (
    <Card className="gap-3 p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <span className={cn("flex size-9 items-center justify-center rounded-lg", toneClass)}>
          <Icon className="size-4.5" />
        </span>
      </div>
      <p className="font-display text-3xl font-semibold tabular">{formatNumber(value)}</p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </Card>
  );
}
