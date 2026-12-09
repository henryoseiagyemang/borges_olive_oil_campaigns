import Link from "next/link";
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

/** Gold is the Borges yellow; silver and bronze stay quiet so first place leads. */
const STYLE: Record<number, { plinth: string; height: string; ring: string; medal: string; order: number }> = {
  1: {
    plinth: "bg-brand-yellow text-brand-ink",
    height: "h-40 sm:h-48",
    ring: "ring-brand-yellow",
    medal: "bg-brand-yellow text-brand-ink",
    order: 0,
  },
  2: {
    plinth: "bg-[#e7e2d4] text-brand-ink dark:bg-[#3a352a] dark:text-[#f6f1e3]",
    height: "h-28 sm:h-34",
    ring: "ring-[#cfc8b4] dark:ring-[#5a5243]",
    medal: "bg-[#e7e2d4] text-brand-ink",
    order: 1,
  },
  3: {
    plinth: "bg-[#d9a173] text-brand-ink dark:bg-[#7a5232] dark:text-[#f6f1e3]",
    height: "h-20 sm:h-24",
    ring: "ring-[#d9a173] dark:ring-[#9b6a42]",
    medal: "bg-[#d9a173] text-brand-ink",
    order: 2,
  },
};

const ordinal = (n: number) => (n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : `${n}th`);

/**
 * Top three on arched plinths (the logo's banner shape), ordered 2 · 1 · 3.
 * The plinths rise once, first place first. The list is keyed by the order of
 * the three, so the entrance replays only when the podium actually changes.
 * Ties keep their shared position.
 */
export function Podium({ entries }: { entries: PodiumEntry[] }) {
  const top = entries.slice(0, 3);
  if (top.length === 0) return null;
  const order = top.length === 3 ? [top[1], top[0], top[2]] : top.length === 2 ? [top[1], top[0]] : [top[0]];

  return (
    <ol
      key={top.map((e) => e.participant_number).join("|")}
      className="mx-auto flex max-w-3xl items-end justify-center gap-3 sm:gap-5"
      aria-label="Top three"
    >
      {order.map((e) => {
        const slot = top.indexOf(e) + 1;
        const style = STYLE[slot];
        return (
          <li key={e.participant_number} className="flex w-1/3 max-w-[13rem] flex-col items-center">
            <Link
              href={`/p/${e.participant_number}`}
              className="group enter-fade flex flex-col items-center gap-2 rounded-xl text-center focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              style={{ ["--i" as string]: style.order + 2 }}
            >
              <span className="relative">
                <ParticipantAvatar
                  name={e.full_name}
                  path={e.avatar_path}
                  className={cn(
                    "ring-4 ring-offset-2 ring-offset-background transition-transform duration-300 ease-(--ease-out-strong) motion-safe:group-hover:scale-105",
                    style.ring,
                    slot === 1 ? "size-20 sm:size-24" : "size-16 sm:size-20",
                  )}
                />
                <span
                  aria-hidden
                  className={cn(
                    "absolute -right-1 -bottom-1 grid size-7 place-items-center rounded-full font-display text-sm font-semibold shadow-sm ring-2 ring-background",
                    style.medal,
                  )}
                >
                  {e.rank_position}
                </span>
              </span>
              <span className="line-clamp-2 text-sm font-semibold group-hover:underline sm:text-base">{e.full_name}</span>
              {e.votes !== null && (
                <span className="text-xs text-muted-foreground tabular sm:text-sm">
                  {formatNumber(e.votes)} vote{e.votes === 1 ? "" : "s"}
                </span>
              )}
            </Link>
            <div
              className={cn(
                "plinth mt-3 flex w-full items-start justify-center rounded-t-[2.5rem] pt-4 font-display text-xl font-semibold sm:text-2xl",
                style.plinth,
                style.height,
              )}
              style={{ ["--i" as string]: style.order }}
            >
              <span>
                {ordinal(e.rank_position)}
                <span className="sr-only"> place</span>
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
