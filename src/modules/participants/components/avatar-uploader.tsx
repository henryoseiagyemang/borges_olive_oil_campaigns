"use client";

import { useRef, useState, useTransition } from "react";
import { Camera, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { ASSET_MIME_TYPES, AVATAR_MAX_BYTES, AVATARS_BUCKET } from "@/lib/storage";
import { updateAvatar } from "../actions";
import { ParticipantAvatarClient } from "./participant-avatar-client";

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** Uploads a profile picture to {userId}/ in the public avatars bucket (owner-only writes). */
export function AvatarUploader({ userId, name, currentPath }: { userId: string; name: string; currentPath: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [path, setPath] = useState(currentPath);
  const [busy, setBusy] = useState(false);
  const [saving, start] = useTransition();

  async function upload(file: File) {
    if (!(ASSET_MIME_TYPES as readonly string[]).includes(file.type)) return void toast.error("Use a JPG, PNG or WebP image.");
    if (file.size > AVATAR_MAX_BYTES) return void toast.error("Profile pictures must be 5 MB or smaller.");
    setBusy(true);
    const objectPath = `${userId}/${crypto.randomUUID()}.${EXT[file.type]}`;
    const storage = getBrowserSupabase().storage.from(AVATARS_BUCKET);
    const { error } = await storage.upload(objectPath, file, { contentType: file.type, cacheControl: "31536000" });
    setBusy(false);
    if (error) return void toast.error("Upload failed. Please try again.");
    start(async () => {
      const result = await updateAvatar(objectPath);
      if (!result.ok) {
        await storage.remove([objectPath]);
        return void toast.error(result.error.message);
      }
      if (path) await storage.remove([path]);
      setPath(objectPath);
      toast.success("Profile picture updated");
    });
  }

  function remove() {
    start(async () => {
      const result = await updateAvatar(null);
      if (!result.ok) return void toast.error(result.error.message);
      if (path) await getBrowserSupabase().storage.from(AVATARS_BUCKET).remove([path]);
      setPath(null);
      toast.success("Profile picture removed");
    });
  }

  return (
    <div className="flex items-center gap-5">
      <div className="relative">
        <ParticipantAvatarClient name={name} path={path} className="size-20 text-lg" />
        {(busy || saving) && (
          <div className="absolute inset-0 flex items-center justify-center rounded-full bg-background/70">
            <Spinner />
          </div>
        )}
      </div>
      <div className="space-y-2">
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
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" disabled={busy || saving} onClick={() => input.current?.click()}>
            <Camera /> {path ? "Change photo" : "Add photo"}
          </Button>
          {path && (
            <Button type="button" variant="ghost" size="sm" disabled={busy || saving} onClick={remove}>
              <Trash2 /> Remove
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">Square photos work best. JPG, PNG or WebP up to 5 MB.</p>
      </div>
    </div>
  );
}
