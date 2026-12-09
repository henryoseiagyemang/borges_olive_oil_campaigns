"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { mediaUrl, type PublicEntry } from "../lib";

/** Photo/video viewer for one entry: main stage + thumbnail strip, keyboard friendly. */
export function EntryViewer({ entry, className }: { entry: PublicEntry; className?: string }) {
  const [index, setIndex] = useState(0);
  const media = entry.media;
  const current = media[index];
  if (!current) return null;
  const go = (delta: number) => setIndex((i) => (i + delta + media.length) % media.length);

  return (
    <div
      className={cn("space-y-3", className)}
      onKeyDown={(e) => {
        if (media.length < 2) return;
        if (e.key === "ArrowRight") go(1);
        if (e.key === "ArrowLeft") go(-1);
      }}
    >
      <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl bg-black">
        {current.kind === "video" ? (
          <video
            key={current.id}
            src={mediaUrl(current.id)}
            poster={mediaUrl(current.id, "thumb")}
            controls
            playsInline
            preload="metadata"
            className="size-full object-contain"
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- /media redirects to a short-lived signed URL
          <img
            key={current.id}
            src={mediaUrl(current.id)}
            alt={current.alt_text ?? `${entry.title} by ${entry.participant.full_name}`}
            className="size-full object-contain"
          />
        )}
        {media.length > 1 && (
          <>
            <Button
              variant="secondary"
              size="icon"
              className="absolute top-1/2 left-2 -translate-y-1/2 rounded-full opacity-90"
              aria-label="Previous"
              onClick={() => go(-1)}
            >
              <ChevronLeft />
            </Button>
            <Button
              variant="secondary"
              size="icon"
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full opacity-90"
              aria-label="Next"
              onClick={() => go(1)}
            >
              <ChevronRight />
            </Button>
            <span className="absolute right-3 bottom-3 rounded-full bg-black/60 px-2 py-0.5 text-xs text-white tabular">
              {index + 1} / {media.length}
            </span>
          </>
        )}
      </div>
      {media.length > 1 && (
        <ul className="flex gap-2 overflow-x-auto pb-1" aria-label="All files in this entry">
          {media.map((m, i) => (
            <li key={m.id}>
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Show ${m.kind} ${i + 1}`}
                aria-current={i === index}
                className={cn(
                  "relative size-16 shrink-0 overflow-hidden rounded-lg ring-2 ring-offset-2 ring-offset-background transition",
                  i === index ? "ring-primary" : "ring-transparent opacity-70 hover:opacity-100",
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
