"use client";

import { useState, ViewTransition } from "react";
import { ChevronLeft, ChevronRight, Play } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { mediaUrl, type PublicEntry } from "../lib";

/**
 * Photo/video viewer for one entry: main stage + thumbnail strip.
 *
 * - Arrow keys swap instantly (keyboard actions never animate).
 * - Clicking prev/next or a thumbnail crossfades through a light blur.
 * - On touch, photos can be swiped; a quick flick is enough (velocity, not
 *   only distance). Videos keep their own controls, so they don't swipe.
 * - `morphName` ties the stage to the gallery thumbnail for the page morph.
 */
export function EntryViewer({ entry, morphName, className }: { entry: PublicEntry; morphName?: string; className?: string }) {
  const [index, setIndex] = useState(0);
  const [animated, setAnimated] = useState(false);
  const reduce = useReducedMotion();
  const media = entry.media;
  const current = media[index];
  if (!current) return null;
  const multi = media.length > 1;
  const show = (next: number, animate: boolean) => {
    setAnimated(animate);
    setIndex((next + media.length) % media.length);
  };

  const stage = (
    <motion.div
      className="relative flex aspect-[4/3] touch-pan-y items-center justify-center overflow-hidden rounded-2xl bg-black"
      drag={multi && current.kind === "image" && !reduce ? "x" : false}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.18}
      onDragEnd={(_, info) => {
        if (info.offset.x < -60 || info.velocity.x < -450) show(index + 1, true);
        else if (info.offset.x > 60 || info.velocity.x > 450) show(index - 1, true);
      }}
    >
      {current.kind === "video" ? (
        <video
          key={current.id}
          src={mediaUrl(current.id)}
          poster={mediaUrl(current.id, "thumb")}
          controls
          playsInline
          preload="metadata"
          className={cn("size-full object-contain", animated && "animate-swap-in")}
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- /media redirects to a short-lived signed URL
        <img
          key={current.id}
          src={mediaUrl(current.id)}
          alt={current.alt_text ?? `${entry.title} by ${entry.participant.full_name}`}
          draggable={false}
          className={cn("size-full object-contain select-none", animated && "animate-swap-in")}
        />
      )}
      {multi && (
        <>
          <Button
            variant="secondary"
            size="icon"
            className="absolute top-1/2 left-3 -translate-y-1/2 rounded-full bg-white/85 text-brand-ink shadow-md backdrop-blur hover:bg-white dark:bg-white/85 dark:text-brand-ink"
            aria-label="Previous"
            onClick={() => show(index - 1, true)}
          >
            <ChevronLeft />
          </Button>
          <Button
            variant="secondary"
            size="icon"
            className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full bg-white/85 text-brand-ink shadow-md backdrop-blur hover:bg-white dark:bg-white/85 dark:text-brand-ink"
            aria-label="Next"
            onClick={() => show(index + 1, true)}
          >
            <ChevronRight />
          </Button>
          <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5" aria-hidden>
            {media.map((m, i) => (
              <span
                key={m.id}
                className={cn(
                  "h-1.5 rounded-full bg-white transition-[width,opacity] duration-300 ease-(--ease-out-strong)",
                  i === index ? "w-5 opacity-100" : "w-1.5 opacity-55",
                )}
              />
            ))}
          </div>
        </>
      )}
    </motion.div>
  );

  return (
    <div
      className={cn("space-y-3", className)}
      onKeyDown={(e) => {
        if (!multi) return;
        if (e.key === "ArrowRight") show(index + 1, false);
        if (e.key === "ArrowLeft") show(index - 1, false);
      }}
    >
      {morphName ? (
        <ViewTransition name={morphName} share="morph" default="none">
          {stage}
        </ViewTransition>
      ) : (
        stage
      )}
      <p className="sr-only" aria-live="polite">
        {multi ? `${current.kind === "video" ? "Video" : "Photo"} ${index + 1} of ${media.length}` : ""}
      </p>
      {multi && (
        <ul className="flex gap-2 overflow-x-auto p-1" aria-label="All files in this entry">
          {media.map((m, i) => (
            <li key={m.id}>
              <button
                type="button"
                onClick={() => show(i, true)}
                aria-label={`Show ${m.kind} ${i + 1}`}
                aria-current={i === index}
                className={cn(
                  "pressable relative block size-16 shrink-0 overflow-hidden rounded-lg ring-2 ring-offset-2 ring-offset-background",
                  i === index ? "ring-primary" : "opacity-70 ring-transparent hover:opacity-100",
                )}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- thumbnail via /media redirect */}
                <img src={mediaUrl(m.id, "thumb")} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
                {m.kind === "video" && <Play className="absolute inset-0 m-auto size-4 fill-white text-white" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
