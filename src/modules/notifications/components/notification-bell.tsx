"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { loadRecentNotifications, markNotificationsRead } from "../actions";
import type { NotificationItem } from "../lib";
import { NotificationIcon } from "./notification-icon";

/**
 * Header bell: unread badge that updates live (Supabase Realtime on the
 * user's own notifications; RLS limits the stream to them), and a dropdown
 * of the latest notifications.
 */
export function NotificationBell({ userId, initialUnread }: { userId: string; initialUnread: number }) {
  const router = useRouter();
  const [unread, setUnread] = useState(initialUnread);
  const [items, setItems] = useState<NotificationItem[] | null>(null);
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  // Counts live arrivals: the bell rings and the badge pops only for these.
  const [rings, setRings] = useState(0);

  // When the server sends a fresh count (navigation/refresh), adopt it.
  const [serverCount, setServerCount] = useState(initialUnread);
  if (serverCount !== initialUnread) {
    setServerCount(initialUnread);
    setUnread(initialUnread);
  }

  useEffect(() => {
    const supabase = getBrowserSupabase();
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
        (payload) => {
          const n = payload.new as NotificationItem;
          setUnread((u) => u + 1);
          setRings((r) => r + 1);
          setItems((prev) => (prev ? [n, ...prev].slice(0, 8) : prev));
          toast(n.title, { description: n.body || undefined, action: n.link ? { label: "View", onClick: () => router.push(n.link!) } : undefined });
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, router]);

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (next) start(async () => setItems(await loadRecentNotifications()));
  }

  function openItem(n: NotificationItem) {
    setOpen(false);
    if (!n.read_at) {
      setUnread((u) => Math.max(0, u - 1));
      setItems((prev) => prev?.map((i) => (i.id === n.id ? { ...i, read_at: new Date().toISOString() } : i)) ?? prev);
      void markNotificationsRead([n.id]);
    }
    if (n.link) router.push(n.link);
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`Notifications${unread ? ` (${unread} unread)` : ""}`}>
          <Bell key={`bell-${rings}`} className={rings > 0 ? "animate-bell-ring origin-top" : undefined} />
          {unread > 0 && (
            <span
              key={`badge-${rings}`}
              className={`${rings > 0 ? "animate-badge-pop " : ""}absolute -top-0.5 -right-0.5 flex min-w-4.5 items-center justify-center rounded-full bg-primary px-1 text-[0.65rem] leading-4.5 font-semibold text-primary-foreground tabular`}
            >
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(24rem,calc(100vw-2rem))] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="font-semibold">Notifications</p>
          {unread > 0 && (
            <Button
              variant="ghost"
              size="xs"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const result = await markNotificationsRead();
                  if (!result.ok) return void toast.error(result.error.message);
                  setUnread(0);
                  setItems((prev) => prev?.map((i) => ({ ...i, read_at: i.read_at ?? new Date().toISOString() })) ?? prev);
                })
              }
            >
              <CheckCheck /> Mark all read
            </Button>
          )}
        </div>
        <div className="max-h-96 overflow-y-auto">
          {items === null ? (
            <div className="space-y-3 p-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : items.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">You&apos;re all caught up.</p>
          ) : (
            <ul className="divide-y">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => openItem(n)}
                    className={cn("flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/60", !n.read_at && "bg-primary/[0.04]")}
                  >
                    <NotificationIcon type={n.type} />
                    <span className="min-w-0 flex-1">
                      <span className={cn("block text-sm", !n.read_at && "font-semibold")}>{n.title}</span>
                      {n.body && <span className="line-clamp-2 block text-xs text-muted-foreground">{n.body}</span>}
                      <span className="mt-0.5 block text-xs text-muted-foreground">{timeAgo(n.created_at)}</span>
                    </span>
                    {!n.read_at && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex justify-between border-t px-4 py-2.5 text-sm">
          <Link href="/portal/notifications" onClick={() => setOpen(false)} className="font-medium text-primary hover:underline">
            See all
          </Link>
          <Link href="/portal/notifications/preferences" onClick={() => setOpen(false)} className="text-muted-foreground hover:text-foreground">
            Settings
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}
