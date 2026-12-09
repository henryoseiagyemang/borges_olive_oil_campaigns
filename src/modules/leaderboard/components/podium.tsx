import Link from "next/link";
import { Crown } from "lucide-react";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ParticipantAvatar } from "@/modules/participants/components/participant-avatar";

type PodiumEntry = {
  rank_position: number;
  participant_number: string;
  full_name: string;
  avatar_path: string | null;
  votes: number | null;
};

const STYLE: Record<number, { plinth: string; height: string; ring: string; label: string }> = {
  1: { plinth: "bg-brand-yellow text-brand-ink", height: "h-36 sm:h-44", ring: "ring-brand-yellow", label: "1st" },
  2: { plinth: "bg-zinc-200 text-zinc-800 dark:bg-zinc-700 dark:text-zinc-100", height: "h-28 sm:h-32", ring: "ring-zinc-300 dark:ring-zinc-500", label: "2nd" },
  3: { plinth: "bg-amber-700/80 text-amber-50", height: "h-20 sm:h-24", ring: "ring-amber-700/70", label: "3rd" },
};

/**
 * Top three on arched plinths (the logo's banner shape). Ordered 2 · 1 · 3 on
 * wide screens; ties keep their shared position label.
 */
export function Podium({ entries }: { entries: PodiumEntry[] }) {
  const top = entries.slice(0, 3);
  if (top.length === 0) return null;
  const order = top.length === 3 ? [top[1], top[0], top[2]] : top.length === 2 ? [top[1], top[0]] : [top[0]];

  return (
    <ol className="mx-auto flex max-w-3xl items-end justify-center gap-3 sm:gap-6" aria-label="Top three">
      {order.map((e) => {
        const slot = top.indexOf(e) + 1;
        const style = STYLE[slot];
        return (
          <li key={e.participant_number} className="flex w-1/3 max-w-[13rem] flex-col items-center">
            <Link href={`/p/${e.participant_number}`} className="group flex flex-col items-center gap-2 text-center">
              {slot === 1 && <Crown className="size-6 text-brand-yellow drop-shadow" aria-hidden />}
              <ParticipantAvatar
                name={e.full_name}
                path={e.avatar_path}
                className={cn("ring-4 transition-transform group-hover:scale-105", style.ring, slot === 1 ? "size-20 sm:size-24" : "size-16 sm:size-20")}
              />
              <span className="line-clamp-2 text-sm font-semibold group-hover:underline sm:text-base">{e.full_name}</span>
              {e.votes !== null && (
                <span className="text-xs text-muted-foreground tabular sm:text-sm">
                  {formatNumber(e.votes)} vote{e.votes === 1 ? "" : "s"}
                </span>
              )}
            </Link>
            <div
              className={cn(
                "mt-3 flex w-full items-start justify-center rounded-t-[2.5rem] pt-3 font-display text-2xl font-semibold shadow-inner sm:text-3xl",
                style.plinth,
                style.height,
              )}
            >
              <span>
                {e.rank_position}
                <span className="sr-only"> place</span>
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
