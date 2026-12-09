"use client";

import { useRef, useState, useTransition } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { ASSET_MAX_BYTES, ASSET_MIME_TYPES, CAMPAIGN_ASSETS_BUCKET, campaignAssetUrl } from "@/lib/storage";
import type { Result } from "@/lib/errors";
import { cn } from "@/lib/utils";

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/**
 * Uploads an image straight to the public campaign-assets bucket (storage RLS
 * lets only this campaign's admins write under {campaignId}/), then saves the
 * path through a Server Action. The old object is removed after a replace.
 */
export function AssetUploader({
  campaignId,
  folder = "",
  currentPath,
  label,
  hint,
  aspect = "aspect-[3/1]",
  disabled,
  onSave,
}: {
  campaignId: string;
  folder?: string;
  currentPath: string | null;
  label: string;
  hint: string;
  aspect?: string;
  disabled?: boolean;
  onSave: (path: string | null) => Promise<Result>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [path, setPath] = useState(currentPath);
  const [uploading, setUploading] = useState(false);
  const [saving, startSaving] = useTransition();
  const url = campaignAssetUrl(path);
  const busy = uploading || saving;

  async function upload(file: File) {
    if (!(ASSET_MIME_TYPES as readonly string[]).includes(file.type)) {
      toast.error("Use a JPG, PNG or WebP image.");
      return;
    }
    if (file.size > ASSET_MAX_BYTES) {
      toast.error("Images must be 10 MB or smaller.");
      return;
    }
    setUploading(true);
    const objectPath = `${campaignId}/${folder ? `${folder}/` : ""}${crypto.randomUUID()}.${EXT[file.type]}`;
    const supabase = getBrowserSupabase();
    const { error } = await supabase.storage
      .from(CAMPAIGN_ASSETS_BUCKET)
      .upload(objectPath, file, { contentType: file.type, cacheControl: "31536000", upsert: false });
    setUploading(false);
    if (error) {
      toast.error("Upload failed. Please try again.");
      return;
    }
    startSaving(async () => {
      const result = await onSave(objectPath);
      if (!result.ok) {
        toast.error(result.error.message);
        await supabase.storage.from(CAMPAIGN_ASSETS_BUCKET).remove([objectPath]);
        return;
      }
      if (path) await supabase.storage.from(CAMPAIGN_ASSETS_BUCKET).remove([path]);
      setPath(objectPath);
      toast.success(`${label} updated`);
    });
  }

  function remove() {
    startSaving(async () => {
      const result = await onSave(null);
      if (!result.ok) return void toast.error(result.error.message);
      if (path) await getBrowserSupabase().storage.from(CAMPAIGN_ASSETS_BUCKET).remove([path]);
      setPath(null);
      toast.success(`${label} removed`);
    });
  }

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{label}</p>
      <div
        className={cn(
          "relative flex items-center justify-center overflow-hidden rounded-xl border border-dashed bg-muted/50",
          aspect,
        )}
      >
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- admin preview of a freshly uploaded public asset
          <img src={url} alt="" className="absolute inset-0 size-full object-cover" />
        ) : (
          <ImagePlus className="size-8 text-muted-foreground" aria-hidden />
        )}
        {busy && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/70">
            <Spinner />
          </div>
        )}
      </div>
      <p className="text-xs text-muted-foreground">{hint}</p>
      {!disabled && (
        <div className="flex gap-2">
          <input
            ref={input}
            type="file"
            accept={ASSET_MIME_TYPES.join(",")}
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void upload(file);
            }}
          />
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>
            <ImagePlus /> {url ? "Replace" : "Upload"}
          </Button>
          {url && (
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={remove}>
              <Trash2 /> Remove
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
