import Link from "next/link";
import { Bell } from "lucide-react";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { cn } from "@/lib/utils";
import { timeAgo } from "@/lib/format";
import { MarkAllReadButton } from "./mark-all-read-button";

type Item = {
  id: string;
  title: string;
  body: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

export function NotificationList({ items }: { items: Item[] }) {
  if (items.length === 0) {
    return (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyMedia variant="icon"><Bell /></EmptyMedia>
          <EmptyTitle>You&apos;re all caught up</EmptyTitle>
          <EmptyDescription>Campaign updates, moderation results and voting reminders will appear here.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  const unread = items.filter((n) => !n.read_at).length;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{unread > 0 ? `${unread} unread` : "All read"}</p>
        {unread > 0 && <MarkAllReadButton />}
      </div>
      <ul className="divide-y divide-border overflow-hidden rounded-xl border bg-card">
        {items.map((n) => {
          const content = (
            <div className="flex gap-3 px-4 py-3.5">
              <span
                aria-hidden
                className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-primary")}
              />
              <div className="min-w-0 flex-1">
                <p className={cn("text-sm", !n.read_at && "font-semibold")}>{n.title}</p>
                {n.body && <p className="text-sm text-muted-foreground">{n.body}</p>}
                <p className="mt-1 text-xs text-muted-foreground">{timeAgo(n.created_at)}</p>
              </div>
            </div>
          );
          return (
            <li key={n.id} className="transition-colors hover:bg-muted/50">
              {n.link ? <Link href={n.link}>{content}</Link> : content}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
