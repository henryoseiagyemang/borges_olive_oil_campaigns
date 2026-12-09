"use client";

import { useTransition } from "react";
import { Film, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { removeMedia } from "../actions";
import { formatBytes, type SignedMedia } from "../lib";

/** Photos and videos of an entry (signed URLs). Removable while the entry is editable. */
export function MediaGrid({
  media,
  submissionId,
  editable = false,
}: {
  media: SignedMedia[];
  submissionId?: string;
  editable?: boolean;
}) {
  const [pending, start] = useTransition();
  if (media.length === 0) return null;
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {media.map((m) => (
        <li key={m.id} className="group relative overflow-hidden rounded-xl border bg-muted">
          <div className="aspect-square">
            {m.kind === "video" ? (
              m.url ? (
                <video
                  src={m.url}
                  poster={m.thumbUrl ?? undefined}
                  controls
                  preload="none"
                  playsInline
                  className="size-full bg-black object-contain"
                />
              ) : (
                <Film className="m-auto size-8 text-muted-foreground" />
              )
            ) : (
              // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URLs from private storage
              <img src={m.thumbUrl ?? m.url ?? ""} alt="" loading="lazy" className="size-full object-cover" />
            )}
          </div>
          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs text-muted-foreground">
            <span>
              {m.kind === "video" ? `Video${m.duration_seconds ? ` · ${Math.round(Number(m.duration_seconds))}s` : ""}` : "Photo"} ·{" "}
              {formatBytes(m.size_bytes)}
            </span>
            {editable && submissionId && (
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Remove file"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const result = await removeMedia(submissionId, m.id);
                    if (!result.ok) toast.error(result.error.message);
                  })
                }
              >
                <Trash2 />
              </Button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
