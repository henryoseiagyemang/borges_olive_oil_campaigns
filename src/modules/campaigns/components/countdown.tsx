"use client";

import { useSyncExternalStore } from "react";

function subscribe(onTick: () => void) {
  const id = window.setInterval(onTick, 30_000);
  return () => window.clearInterval(id);
}
const getNow = () => Math.floor(Date.now() / 30_000) * 30_000;

function format(ms: number) {
  if (ms <= 0) return "now";
  const minutes = Math.floor(ms / 60_000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${Math.max(mins, 1)}m`;
}

/** "closes in 2d 4h". Rendered on the client only (it depends on the current time). */
export function Countdown({ to, prefix, className }: { to: string; prefix: string; className?: string }) {
  const now = useSyncExternalStore(subscribe, getNow, () => null);
  if (now === null) return <span className={className}>&nbsp;</span>;
  const ms = new Date(to).getTime() - now;
  return (
    <span className={className}>
      {ms > 0 ? `${prefix} ${format(ms)}` : `${prefix.replace(/ in$/, "")} ended`}
    </span>
  );
}
