"use client";

import { Heart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useVoting } from "./voting-provider";

/**
 * Vote button. Shows "Voted" once this browser has voted, and the public total
 * when the campaign shows totals. Disabled outside the voting window.
 */
export function VoteButton({
  submissionId,
  votingOpen,
  size = "default",
  className,
}: {
  submissionId: string;
  votingOpen: boolean;
  size?: "sm" | "default" | "lg";
  className?: string;
}) {
  const { hasVoted, count, isPending, vote } = useVoting();
  const voted = hasVoted(submissionId);
  const pending = isPending(submissionId);
  const total = count(submissionId);

  if (!votingOpen && total === null) return null;

  return (
    <Button
      type="button"
      size={size}
      variant={voted ? "secondary" : "default"}
      disabled={!votingOpen || voted || pending}
      aria-pressed={voted}
      onClick={(e) => {
        e.stopPropagation();
        void vote(submissionId);
      }}
      className={cn("gap-1.5 rounded-full tabular disabled:opacity-100", !votingOpen && "opacity-80", className)}
      aria-label={voted ? "You voted for this entry" : votingOpen ? "Vote for this entry" : "Votes"}
    >
      {pending ? <Spinner /> : <Heart className={cn(voted && "fill-current text-primary")} />}
      {votingOpen ? (voted ? "Voted" : "Vote") : null}
      {total !== null && <span className={cn(votingOpen && "border-l border-current/25 pl-1.5")}>{formatNumber(total)}</span>}
    </Button>
  );
}
