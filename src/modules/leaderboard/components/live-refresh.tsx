"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getBrowserSupabase } from "@/lib/supabase/browser";

/**
 * Keeps a leaderboard current: refreshes when vote totals for the campaign
 * change (Supabase Realtime; available when totals are public) and every
 * minute as a fallback. Refreshes are debounced so vote bursts cause one reload.
 */
export function LiveRefresh({ campaignId }: { campaignId: string }) {
  const router = useRouter();
  const timer = useRef<number | undefined>(undefined);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const refresh = () => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => router.refresh(), 1500);
    };
    const supabase = getBrowserSupabase();
    const channel = supabase
      .channel(`tallies:${campaignId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "participant_week_tallies", filter: `campaign_id=eq.${campaignId}` },
        refresh,
      )
      .subscribe((status) => setLive(status === "SUBSCRIBED"));
    const poll = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 60_000);
    return () => {
      window.clearTimeout(timer.current);
      window.clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [campaignId, router]);

  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite">
      <span className={`size-2 rounded-full ${live ? "animate-pulse bg-brand-olive" : "bg-muted-foreground/50"}`} aria-hidden />
      {live ? "Live" : "Updates every minute"}
    </span>
  );
}
