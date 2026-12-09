"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Film, ImageIcon, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { MediaError } from "@/lib/media/errors";
import { extensionFor, uploadResumable } from "@/lib/media/upload";
import { cn } from "@/lib/utils";
import { discardUpload, finalizeMedia } from "../actions";
import { formatBytes } from "../lib";

type Rules = {
  allowedMedia: ("image" | "video")[];
  maxImages: number;
  maxVideos: number;
  maxFileSizeMb: number;
  maxVideoSeconds: number;
};

type Item = {
  key: string;
  name: string;
  kind: "image" | "video";
  stage: "preparing" | "uploading" | "checking" | "done" | "error";
  progress: number;
  note?: string;
  error?: string;
};

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"];

export function MediaUploader({
  submissionId,
  objectPrefix,
  rules,
  counts,
}: {
  submissionId: string;
  /** {campaign}/{week}/{campaign_participant}/{submission} */
  objectPrefix: string;
  rules: Rules;
  counts: { images: number; videos: number };
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [dragging, setDragging] = useState(false);
  const busy = items.some((i) => i.stage === "preparing" || i.stage === "uploading" || i.stage === "checking");

  const accept = [
    ...(rules.allowedMedia.includes("image") ? IMAGE_TYPES : []),
    ...(rules.allowedMedia.includes("video") ? VIDEO_TYPES : []),
  ];
  const imagesLeft = rules.allowedMedia.includes("image") ? Math.max(0, rules.maxImages - counts.images) : 0;
  const videosLeft = rules.allowedMedia.includes("video") ? Math.max(0, rules.maxVideos - counts.videos) : 0;

  const update = (key: string, patch: Partial<Item>) =>
    setItems((list) => list.map((i) => (i.key === key ? { ...i, ...patch } : i)));

  async function processFile(file: File, key: string, kind: "image" | "video") {
    const maxBytes = rules.maxFileSizeMb * 1024 * 1024;
    const uploaded: string[] = [];
    try {
      // 1. Prepare: shrink if needed, read dimensions/duration, make a thumbnail.
      let blob: Blob;
      let thumb: Blob;
      let width: number | null = null;
      let height: number | null = null;
      let duration: number | null = null;

      if (kind === "image") {
        const { readImage, fitImage, imageThumbnail } = await import("@/lib/media/images");
        const bitmap = await readImage(file);
        const fitted = await fitImage(file, bitmap, maxBytes);
        const t = await imageThumbnail(bitmap);
        bitmap.close();
        blob = fitted.blob;
        thumb = t.blob;
        width = fitted.width;
        height = fitted.height;
        if (fitted.resized) update(key, { note: `Resized to ${formatBytes(blob.size)}` });
      } else {
        const [{ prepareVideo }, { videoPoster }] = await Promise.all([
          import("@/lib/media/video"),
          import("@/lib/media/images"),
        ]);
        const video = await prepareVideo(file, {
          maxSeconds: rules.maxVideoSeconds,
          onProgress: (p) => update(key, { progress: Math.round(p * 100), note: "Optimising video for upload…" }),
        });
        if (video.blob.size > maxBytes) {
          throw new MediaError(`Videos must be ${rules.maxFileSizeMb} MB or smaller this week. Try a shorter clip.`);
        }
        blob = video.blob;
        duration = Math.round(video.durationSeconds * 100) / 100;
        width = video.width;
        height = video.height;
        thumb = (await videoPoster(blob)).blob;
        update(key, {
          note: video.compressed
            ? `Optimised ${formatBytes(file.size)} → ${formatBytes(blob.size)}`
            : `${Math.round(video.durationSeconds)}s · ${formatBytes(blob.size)}`,
        });
      }

      // 2. Upload file + thumbnail (resumable, straight to storage).
      const mime = blob.type || file.type;
      const ext = extensionFor(mime);
      const thumbExt = extensionFor(thumb.type);
      if (!ext || !thumbExt) throw new MediaError("This file type isn't supported.");
      const name = crypto.randomUUID();
      const storagePath = `${objectPrefix}/${name}.${ext}`;
      const thumbnailPath = `${objectPrefix}/thumbs/${name}.${thumbExt}`;

      update(key, { stage: "uploading", progress: 0 });
      await uploadResumable("submissions", storagePath, blob, {
        onProgress: (p) => update(key, { progress: Math.round(p * 95) }),
      });
      uploaded.push(storagePath);
      await uploadResumable("submissions", thumbnailPath, thumb);
      uploaded.push(thumbnailPath);

      // 3. Server verifies the real file type and records it against the week's limits.
      update(key, { stage: "checking", progress: 97 });
      const result = await finalizeMedia({
        submissionId,
        storagePath,
        thumbnailPath,
        kind,
        mimeType: mime,
        thumbnailMime: thumb.type,
        originalFilename: file.name,
        width,
        height,
        durationSeconds: duration,
      });
      if (!result.ok) throw new MediaError(result.error.message);
      update(key, { stage: "done", progress: 100 });
    } catch (error) {
      if (uploaded.length) await discardUpload(submissionId, uploaded);
      update(key, {
        stage: "error",
        error: error instanceof MediaError ? error.message : "Something went wrong with this file. Please try again.",
      });
    }
  }

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    let images = imagesLeft;
    let videos = videosLeft;
    const queue: { file: File; item: Item }[] = [];
    for (const file of Array.from(files)) {
      const kind = IMAGE_TYPES.includes(file.type) ? "image" : VIDEO_TYPES.includes(file.type) ? "video" : null;
      const key = crypto.randomUUID();
      const base = { key, name: file.name, progress: 0 } as const;
      if (!kind || !rules.allowedMedia.includes(kind)) {
        queue.push({ file, item: { ...base, kind: "image", stage: "error", error: "This file type isn't accepted this week." } });
        continue;
      }
      if ((kind === "image" ? images : videos) <= 0) {
        queue.push({
          file,
          item: { ...base, kind, stage: "error", error: `You can add up to ${kind === "image" ? rules.maxImages : rules.maxVideos} ${kind}s.` },
        });
        continue;
      }
      if (kind === "image") images--;
      else videos--;
      queue.push({ file, item: { ...base, kind, stage: "preparing" } });
    }
    setItems((list) => [...queue.map((q) => q.item), ...list.filter((i) => i.stage !== "done")]);
    // Process one at a time: video encoding is heavy, and limits are checked in order.
    for (const { file, item } of queue) {
      if (item.stage === "preparing") await processFile(file, item.key, item.kind);
    }
    router.refresh();
  }

  const full = imagesLeft + videosLeft === 0;

  return (
    <div className="space-y-4">
      <div
        className={cn(
          "flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed p-6 text-center transition-[transform,border-color,background-color] duration-200 ease-(--ease-out-strong)",
          full ? "opacity-60" : "hover:border-primary/40 hover:bg-primary/5",
          dragging && !full && "scale-[0.99] border-primary bg-primary/8 motion-reduce:scale-100",
        )}
        onDragOver={(e) => e.preventDefault()}
        onDragEnter={() => setDragging(true)}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!busy && !full) void onFiles(e.dataTransfer.files);
        }}
      >
        <Upload className="size-8 text-primary" aria-hidden />
        <div className="space-y-1">
          <p className="font-medium">{full ? "You've added the maximum number of files" : "Drop files here or choose them"}</p>
          <p className="text-sm text-muted-foreground">
            {[
              rules.allowedMedia.includes("image") && `${imagesLeft} more photo${imagesLeft === 1 ? "" : "s"}`,
              rules.allowedMedia.includes("video") &&
                `${videosLeft} more video${videosLeft === 1 ? "" : "s"} (up to ${rules.maxVideoSeconds}s)`,
            ]
              .filter(Boolean)
              .join(" · ")}
            {" · "}JPG, PNG, WebP, MP4, MOV or WebM
          </p>
        </div>
        <input
          ref={input}
          type="file"
          multiple
          accept={accept.join(",")}
          className="sr-only"
          onChange={(e) => {
            const files = e.target.files;
            void onFiles(files).finally(() => {
              if (input.current) input.current.value = "";
            });
          }}
        />
        <Button type="button" onClick={() => input.current?.click()} disabled={busy || full}>
          Choose files
        </Button>
        <p className="text-xs text-muted-foreground">
          Large videos are optimised on your device before uploading. Keep this page open until it finishes.
        </p>
      </div>

      {items.length > 0 && (
        <ul className="space-y-2" aria-live="polite">
          {items.map((item) => (
            <li key={item.key} className="enter rounded-xl border bg-card p-3">
              <div className="flex items-center gap-3">
                {item.kind === "video" ? (
                  <Film className="size-4 shrink-0 text-muted-foreground" />
                ) : (
                  <ImageIcon className="size-4 shrink-0 text-muted-foreground" />
                )}
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{item.name}</span>
                {item.stage === "done" && <CheckCircle2 className="animate-badge-pop size-4 text-success" aria-label="Uploaded" />}
                {item.stage === "error" && <AlertCircle className="size-4 text-destructive" aria-label="Failed" />}
              </div>
              {item.stage !== "error" && item.stage !== "done" && (
                <div className="mt-2 space-y-1">
                  <Progress value={item.progress} />
                  <p key={item.stage} className="enter-fade text-xs text-muted-foreground tabular">
                    {item.stage === "preparing" ? (item.note ?? "Preparing…") : item.stage === "uploading" ? `Uploading… ${item.progress}%` : "Checking file…"}
                  </p>
                </div>
              )}
              {item.stage === "done" && item.note && <p className="mt-1 text-xs text-muted-foreground">{item.note}</p>}
              {item.error && <p className="mt-1 text-sm text-destructive">{item.error}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
