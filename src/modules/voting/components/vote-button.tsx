"use client";

import { Heart } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { NumberRoll } from "@/components/motion/number-roll";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useVoting } from "./voting-provider";

/** Six dots in the brand colours, flung once around the heart. */
const BURST = Array.from({ length: 6 }, (_, i) => {
  const angle = (i / 6) * Math.PI * 2 - Math.PI / 2;
  return { x: Math.cos(angle) * 15, y: Math.sin(angle) * 15, olive: i % 2 === 0 };
});

/**
 * Vote button. Shows "Voted" once this browser has voted, and the public total
 * when the campaign shows totals. Disabled outside the voting window.
 *
 * A vote cast during this visit is confirmed by motion instead of a toast: the
 * heart pops on a spring with one burst, the label crossfades through a light
 * blur, and the count rolls to its new value. State loaded from the server on
 * page load never animates. Reduced motion keeps only the crossfade.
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
  const { hasVoted, count, isPending, justVoted, vote } = useVoting();
  const reduce = useReducedMotion();
  const voted = hasVoted(submissionId);
  const pending = isPending(submissionId);
  const total = count(submissionId);
  const celebrate = justVoted(submissionId) && !reduce;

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
      <span className="relative grid size-4 place-items-center">
        {pending ? (
          <Spinner />
        ) : (
          <motion.span
            key={voted ? "voted" : "idle"}
            className="grid place-items-center"
            initial={celebrate ? { scale: 0.6 } : false}
            animate={{ scale: 1 }}
            transition={{ type: "spring", duration: 0.45, bounce: 0.5 }}
          >
            <Heart className={cn(voted && "fill-current text-primary")} />
          </motion.span>
        )}
        {celebrate &&
          BURST.map((dot, i) => (
            <motion.span
              key={i}
              aria-hidden
              className={cn("pointer-events-none absolute size-1 rounded-full", dot.olive ? "bg-brand-olive" : "bg-brand-red")}
              initial={{ x: 0, y: 0, scale: 0.4, opacity: 1 }}
              animate={{ x: dot.x, y: dot.y, scale: 1, opacity: 0 }}
              transition={{ duration: 0.55, ease: [0.23, 1, 0.32, 1] }}
            />
          ))}
      </span>
      {votingOpen && (
        <motion.span
          key={voted ? "voted-label" : "vote-label"}
          initial={celebrate || (voted && reduce) ? { opacity: 0, filter: "blur(2px)" } : false}
          animate={{ opacity: 1, filter: "blur(0px)" }}
          transition={{ duration: 0.2 }}
        >
          {voted ? "Voted" : "Vote"}
        </motion.span>
      )}
      {total !== null && (
        <span className={cn(votingOpen && "border-l border-current/25 pl-1.5")}>
          <NumberRoll value={total} format={formatNumber} animate={celebrate} />
        </span>
      )}
    </Button>
  );
}
