"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { formatDateTime, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { markNotificationsRead } from "../actions";
import type { NotificationItem } from "../lib";
import { MarkAllReadButton } from "./mark-all-read-button";
import { NotificationIcon } from "./notification-icon";

export function NotificationList({ items: initial, unreadOnly = false }: { items: NotificationItem[]; unreadOnly?: boolean }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const unread = items.filter((n) => !n.read_at).length;

  function open(n: NotificationItem) {
    if (!n.read_at) {
      setItems((prev) => prev.map((i) => (i.id === n.id ? { ...i, read_at: new Date().toISOString() } : i)));
      void markNotificationsRead([n.id]);
    }
    if (n.link) router.push(n.link);
  }

  if (items.length === 0) {
    return (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Bell />
          </EmptyMedia>
          <EmptyTitle>{unreadOnly ? "No unread notifications" : "You're all caught up"}</EmptyTitle>
          <EmptyDescription>Campaign updates, entry reviews and voting reminders will appear here.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{unread > 0 ? `${unread} unread` : "All read"}</p>
        {unread > 0 && <MarkAllReadButton />}
      </div>
      <ul className="divide-y divide-border overflow-hidden rounded-xl border bg-card">
        {items.map((n) => (
          <li key={n.id}>
            <button
              type="button"
              onClick={() => open(n)}
              className={cn("flex w-full gap-3 px-4 py-3.5 text-left transition-colors hover:bg-muted/50", !n.read_at && "bg-primary/[0.04]")}
            >
              <NotificationIcon type={n.type} />
              <div className="min-w-0 flex-1">
                <p className={cn("text-sm", !n.read_at && "font-semibold")}>{n.title}</p>
                {n.body && <p className="text-sm text-muted-foreground">{n.body}</p>}
                <p className="mt-1 text-xs text-muted-foreground" title={formatDateTime(n.created_at)}>
                  {timeAgo(n.created_at)}
                </p>
              </div>
              {!n.read_at && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
            </button>
          </li>
        ))}
      </ul>
      <p className="text-center text-xs text-muted-foreground">
        Choose what you hear about in{" "}
        <Link href="/portal/notifications/preferences" className="underline hover:text-foreground">
          notification settings
        </Link>
        .
      </p>
    </div>
  );
}
