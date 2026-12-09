import {
  Archive,
  Bell,
  CalendarClock,
  CheckCircle2,
  Flag,
  Inbox,
  Megaphone,
  MessageSquareWarning,
  Sparkles,
  Trophy,
  Vote,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ICONS: Record<string, { icon: typeof Bell; className: string }> = {
  campaign_published: { icon: Megaphone, className: "bg-primary/10 text-primary" },
  registration_opened: { icon: Flag, className: "bg-primary/10 text-primary" },
  week_published: { icon: Sparkles, className: "bg-brand-yellow/30 text-brand-ink dark:text-brand-yellow" },
  submission_received: { icon: Inbox, className: "bg-sky-500/10 text-sky-700 dark:text-sky-300" },
  submission_approved: { icon: CheckCircle2, className: "bg-brand-olive/15 text-brand-olive" },
  submission_rejected: { icon: MessageSquareWarning, className: "bg-destructive/10 text-destructive" },
  submission_deadline_soon: { icon: CalendarClock, className: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
  voting_opened: { icon: Vote, className: "bg-primary/10 text-primary" },
  voting_closing_soon: { icon: CalendarClock, className: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
  campaign_completed: { icon: Trophy, className: "bg-brand-yellow/30 text-brand-ink dark:text-brand-yellow" },
  final_leaderboard: { icon: Trophy, className: "bg-brand-yellow/30 text-brand-ink dark:text-brand-yellow" },
  export_ready: { icon: Archive, className: "bg-muted text-foreground" },
};

export function NotificationIcon({ type, className }: { type: string; className?: string }) {
  const { icon: Icon, className: tone } = ICONS[type] ?? { icon: Bell, className: "bg-muted text-foreground" };
  return (
    <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full", tone, className)} aria-hidden>
      <Icon className="size-4" />
    </span>
  );
}
