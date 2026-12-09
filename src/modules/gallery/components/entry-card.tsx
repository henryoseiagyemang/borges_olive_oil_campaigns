import { ViewTransition } from "react";
import { Film, Images, Play } from "lucide-react";
import { ParticipantAvatar } from "@/modules/participants/components/participant-avatar";
import { mediaUrl, type GalleryItem } from "../lib";

/** Gallery tile. Rendered as a button by the grid (opens the lightbox). */
export function EntryCardContent({ item }: { item: GalleryItem }) {
  return (
    <>
      <div className="relative aspect-[4/5] overflow-hidden bg-muted">
        {/* Same name as the entry page's stage: the thumbnail morphs into it on navigation. */}
        <ViewTransition name={`entry-${item.submission_id}`} share="morph" default="none">
          {/* eslint-disable-next-line @next/next/no-img-element -- /media redirects to a short-lived signed URL */}
          <img
            src={mediaUrl(item.cover_media_id, "thumb")}
            alt=""
            loading="lazy"
            decoding="async"
            className="lift-media size-full object-cover"
          />
        </ViewTransition>
        {item.cover_kind === "video" && (
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm">
              <Play className="ml-0.5 size-5 fill-current" />
            </span>
          </span>
        )}
        <span className="absolute top-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-[0.7rem] font-semibold text-white backdrop-blur-sm">
          Week {item.week_number}
        </span>
        {item.media_count > 1 && (
          <span className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[0.7rem] font-semibold text-white backdrop-blur-sm">
            {item.video_count > 0 ? <Film className="size-3" /> : <Images className="size-3" />}
            {item.media_count}
          </span>
        )}
      </div>
      <div className="flex items-center gap-2.5 p-3">
        <ParticipantAvatar name={item.full_name} path={item.avatar_path} className="size-8" />
        <div className="min-w-0 text-left">
          <p className="truncate text-sm font-semibold">{item.title}</p>
          <p className="truncate text-xs text-muted-foreground">{item.full_name}</p>
        </div>
      </div>
    </>
  );
}
