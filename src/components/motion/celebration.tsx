"use client";

import { useEffect, useState } from "react";

const EVENT = "borges:celebrate";

/**
 * One-time brand moment for rare milestones (an entry sent for review, a
 * campaign joined, a participant number issued): the red arch sweeps up and an
 * olive sprig draws itself, under a second, then it all fades. Decorative only
 * (the toast carries the message), never blocks input, and is skipped entirely
 * under reduced motion.
 */
export function celebrate() {
  if (typeof window === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  window.dispatchEvent(new CustomEvent(EVENT));
}

export function Celebration() {
  const [run, setRun] = useState(0);

  useEffect(() => {
    let timer: number | undefined;
    const onCelebrate = () => {
      setRun((r) => r + 1);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setRun(0), 1600);
    };
    window.addEventListener(EVENT, onCelebrate);
    return () => {
      window.removeEventListener(EVENT, onCelebrate);
      window.clearTimeout(timer);
    };
  }, []);

  if (!run) return null;
  return (
    <div key={run} aria-hidden className="celebration pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex justify-center">
      <div className="relative h-40 w-[min(34rem,100vw)] overflow-hidden">
        <div className="celebration-arch banner-arch absolute inset-x-[-8%] bottom-0 h-24 bg-brand-red" />
        <div className="celebration-arch banner-arch absolute inset-x-[-8%] bottom-0 h-[4.6rem] border-t-[3px] border-white/90 [animation-delay:60ms]" />
        <svg className="absolute bottom-16 left-1/2 w-40 -translate-x-1/2 text-brand-olive" viewBox="0 0 160 48" fill="none">
          <path className="celebration-stem" d="M6 30 C 50 26, 100 22, 154 18" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          <g transform="rotate(-24 46 18)">
            <ellipse className="celebration-leaf [animation-delay:260ms]" cx="46" cy="18" rx="13" ry="5.5" fill="currentColor" />
          </g>
          <g transform="rotate(24 78 34)">
            <ellipse className="celebration-leaf [animation-delay:340ms]" cx="78" cy="34" rx="13" ry="5.5" fill="currentColor" />
          </g>
          <g transform="rotate(-24 110 11)">
            <ellipse className="celebration-leaf [animation-delay:420ms]" cx="110" cy="11" rx="13" ry="5.5" fill="currentColor" />
          </g>
          <circle className="celebration-leaf [animation-delay:520ms]" cx="140" cy="26" r="6.5" fill="var(--brand-ink)" />
        </svg>
      </div>
    </div>
  );
}
