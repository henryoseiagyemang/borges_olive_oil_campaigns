"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Archive, Download, Eye, Film, Play } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { SubmissionBadge } from "@/modules/submissions/components/submission-badge";
import { formatBytes } from "@/modules/submissions/lib";
import { getMediaDownloadUrl, requestExport } from "../actions";
import type { LibraryItem } from "../server/queries";

function startDownload(url: string) {
  const a = document.createElement("a");
  a.href = url;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function MediaLibrary({
  campaignId,
  weekId,
  status,
  items,
  canExport,
}: {
  campaignId: string;
  weekId?: string;
  status: string;
  items: LibraryItem[];
  canExport: boolean;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [preview, setPreview] = useState<LibraryItem | null>(null);
  const [pending, start] = useTransition();
  const allSelected = items.length > 0 && items.every((i) => selected.has(i.media_id));
  const selectedBytes = items.filter((i) => selected.has(i.media_id)).reduce((a, i) => a + Number(i.size_bytes), 0);

  const toggle = (id: string, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const exportNow = (payload: Parameters<typeof requestExport>[0], label: string) =>
    start(async () => {
      const result = await requestExport(payload);
      if (!result.ok) return void toast.error(result.error.message);
      toast.success(`${label} export started. We'll notify you when it's ready.`);
      setSelected(new Set());
      router.push("/admin/media/exports");
    });

  const download = (item: LibraryItem) =>
    start(async () => {
      const result = await getMediaDownloadUrl(item.media_id);
      if (!result.ok) return void toast.error(result.error.message);
      startDownload(result.data.url);
    });

  const statuses = status === "all" ? undefined : ([status] as ("approved" | "pending_review" | "rejected" | "flagged")[]);

  return (
    <div className="space-y-4">
      <div className="flex min-h-10 flex-wrap items-center gap-2 rounded-xl border bg-card p-2">
        <label className="flex items-center gap-2 px-2 text-sm">
          <Checkbox
            checked={allSelected}
            onCheckedChange={(v) => setSelected(v ? new Set(items.map((i) => i.media_id)) : new Set())}
            aria-label="Select all on this page"
          />
          {selected.size > 0 ? `${selected.size} selected · ${formatBytes(selectedBytes)}` : "Select all on this page"}
        </label>
        {canExport && (
          <div className="ml-auto flex flex-wrap gap-2">
            {selected.size > 0 && (
              <Button
                size="sm"
                disabled={pending}
                onClick={() => exportNow({ campaignId, scope: "selection", mediaIds: [...selected] }, "Selection")}
              >
                {pending ? <Spinner /> : <Archive />} Download selected (ZIP)
              </Button>
            )}
            {weekId && (
              <Button
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={() => exportNow({ campaignId, scope: "week", weekId, statuses }, "Week")}
              >
                <Archive /> Export this week
              </Button>
            )}
            <Button size="sm" variant="outline" disabled={pending} onClick={() => exportNow({ campaignId, scope: "campaign", statuses }, "Campaign")}>
              <Archive /> Export whole campaign
            </Button>
          </div>
        )}
      </div>
      {canExport && (
        <p className="text-xs text-muted-foreground">
          Week and campaign exports include entries with the status filter shown ({status === "all" ? "every status" : status.replace("_", " ")}).
          Large exports are split into ZIP files of up to 45 MB.
        </p>
      )}

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {items.map((item) => {
          const isSelected = selected.has(item.media_id);
          return (
            <li
              key={item.media_id}
              className={cn("group relative overflow-hidden rounded-xl border bg-card", isSelected && "ring-2 ring-primary")}
            >
              <button type="button" className="relative block aspect-square w-full bg-muted" onClick={() => setPreview(item)} aria-label={`Preview ${item.original_filename}`}>
                {item.thumbUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- signed URL from private storage
                  <img src={item.thumbUrl} alt="" loading="lazy" className="size-full object-cover" />
                ) : (
                  <Film className="m-auto size-8 text-muted-foreground" />
                )}
                {item.kind === "video" && (
                  <Play className="absolute inset-0 m-auto size-8 fill-white text-white drop-shadow" aria-hidden />
                )}
              </button>
              <div className="absolute top-2 left-2 rounded-md bg-background/90 p-1">
                <Checkbox checked={isSelected} onCheckedChange={(v) => toggle(item.media_id, v === true)} aria-label={`Select ${item.original_filename}`} />
              </div>
              <div className="space-y-1 p-2.5">
                <p className="truncate text-xs font-medium" title={item.submission_title}>
                  {item.full_name} · W{item.week_number}
                </p>
                <div className="flex items-center justify-between gap-1">
                  <SubmissionBadge status={item.submission_status} />
                  <span className="text-[0.7rem] text-muted-foreground tabular">{formatBytes(Number(item.size_bytes))}</span>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <Dialog open={preview !== null} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="sm:max-w-3xl">
          {preview && (
            <>
              <DialogHeader>
                <DialogTitle>{preview.submission_title}</DialogTitle>
                <DialogDescription>
                  {preview.full_name} ({preview.participant_number}) · Week {preview.week_number} · {preview.original_filename} ·{" "}
                  {formatBytes(Number(preview.size_bytes))}
                </DialogDescription>
              </DialogHeader>
              <div className="flex max-h-[65dvh] items-center justify-center overflow-hidden rounded-lg bg-black">
                {preview.kind === "video" ? (
                  <video src={preview.url ?? undefined} poster={preview.thumbUrl ?? undefined} controls playsInline className="max-h-[65dvh] w-full" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element -- signed URL from private storage
                  <img src={preview.url ?? preview.thumbUrl ?? ""} alt="" className="max-h-[65dvh] object-contain" />
                )}
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => download(preview)} disabled={pending}>
                  {pending ? <Spinner /> : <Download />} Download original
                </Button>
                <Button variant="ghost" onClick={() => setPreview(null)}>
                  <Eye /> Close
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
