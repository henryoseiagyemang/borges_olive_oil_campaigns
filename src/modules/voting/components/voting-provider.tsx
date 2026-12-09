"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { publicEnv } from "@/lib/env";
import type { VoteResponse, VoterState } from "../lib";

type VotingContext = {
  /** Has this browser/account voted for the entry (valid vote)? */
  hasVoted: (submissionId: string) => boolean;
  /** Public total, or null when the campaign hides totals / unknown. */
  count: (submissionId: string) => number | null;
  /** Voted during this visit (drives the one-time celebration, not page loads). */
  justVoted: (submissionId: string) => boolean;
  isPending: (submissionId: string) => boolean;
  vote: (submissionId: string) => Promise<void>;
  /** Ask the provider to load state for more entries (e.g. after infinite scroll). */
  track: (submissionIds: string[]) => void;
};

const Ctx = createContext<VotingContext | null>(null);

export function useVoting() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useVoting must be used inside <VotingProvider>");
  return ctx;
}

/**
 * Holds one invisible Turnstile widget for the page and this device's vote
 * state. Each vote requests a fresh single-use token, posts to /api/votes and
 * updates the UI from the server's answer (no client-side totals).
 */
export function VotingProvider({ submissionIds, children }: { submissionIds: string[]; children: React.ReactNode }) {
  const { resolvedTheme } = useTheme();
  const widget = useRef<TurnstileInstance | undefined>(undefined);
  const [voted, setVoted] = useState<Set<string>>(new Set());
  const [counts, setCounts] = useState<Record<string, number | null>>({});
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [recent, setRecent] = useState<Set<string>>(new Set());
  const [announcement, setAnnouncement] = useState("");
  const loaded = useRef<Set<string>>(new Set());

  const track = useCallback((ids: string[]) => {
    const fresh = ids.filter((id) => !loaded.current.has(id));
    if (fresh.length === 0) return;
    fresh.forEach((id) => loaded.current.add(id));
    for (let i = 0; i < fresh.length; i += 100) {
      const batch = fresh.slice(i, i + 100);
      void fetch(`/api/votes/state?ids=${batch.join(",")}`, { credentials: "same-origin" })
        .then((r) => (r.ok ? (r.json() as Promise<VoterState>) : null))
        .then((state) => {
          if (!state) return;
          setVoted((prev) => new Set([...prev, ...state.voted]));
          setCounts((prev) => ({ ...prev, ...state.counts }));
        })
        .catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    track(submissionIds);
  }, [submissionIds, track]);

  const vote = useCallback(async (submissionId: string) => {
    setPending((p) => new Set(p).add(submissionId));
    try {
      const turnstile = widget.current;
      if (!turnstile) throw new Error("not-ready");
      turnstile.reset();
      turnstile.execute();
      const token = await turnstile.getResponsePromise(30_000);
      const res = await fetch("/api/votes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ submissionId, token }),
      });
      const result = (await res.json()) as VoteResponse;
      if (result.ok) {
        setVoted((prev) => new Set(prev).add(submissionId));
        setCounts((prev) => ({ ...prev, [submissionId]: result.votes }));
        setRecent((prev) => new Set(prev).add(submissionId));
        // The button's animation is the confirmation; screen readers hear this.
        setAnnouncement(result.message);
      } else {
        if (result.code === "duplicate") setVoted((prev) => new Set(prev).add(submissionId));
        toast.error(result.message);
      }
    } catch {
      toast.error("We couldn't record your vote. Please check your connection and try again.");
    } finally {
      widget.current?.reset();
      setPending((p) => {
        const next = new Set(p);
        next.delete(submissionId);
        return next;
      });
    }
  }, []);

  const value = useMemo<VotingContext>(
    () => ({
      hasVoted: (id) => voted.has(id),
      count: (id) => counts[id] ?? null,
      justVoted: (id) => recent.has(id),
      isPending: (id) => pending.has(id),
      vote,
      track,
    }),
    [voted, counts, pending, recent, vote, track],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
      {/* Invisible unless Cloudflare needs the visitor to interact; then it appears in the corner. */}
      <div className="fixed right-4 bottom-4 z-50">
        <Turnstile
          ref={widget}
          siteKey={publicEnv.NEXT_PUBLIC_TURNSTILE_SITE_KEY}
          options={{
            action: "vote",
            execution: "execute",
            appearance: "interaction-only",
            theme: resolvedTheme === "dark" ? "dark" : "light",
          }}
        />
      </div>
    </Ctx.Provider>
  );
}
