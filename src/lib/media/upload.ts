"use client";

import { Upload } from "tus-js-client";
import { getBrowserSupabase } from "@/lib/supabase/browser";
import { publicEnv } from "@/lib/env";
import { MediaError } from "./errors";

/**
 * Resumable (TUS) upload straight to Supabase Storage. Storage RLS decides
 * whether the signed-in user may write the object; files never pass through
 * our servers. Supabase requires 6 MB chunks.
 */
export async function uploadResumable(
  bucket: string,
  objectName: string,
  file: Blob,
  { onProgress, signal }: { onProgress?: (fraction: number) => void; signal?: AbortSignal } = {},
): Promise<void> {
  const { data } = await getBrowserSupabase().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new MediaError("Your session expired. Please sign in again.");

  await new Promise<void>((resolve, reject) => {
    const upload = new Upload(file, {
      endpoint: `${publicEnv.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/upload/resumable`,
      retryDelays: [0, 2000, 5000, 10000],
      headers: { authorization: `Bearer ${token}`, "x-upsert": "false" },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      chunkSize: 6 * 1024 * 1024,
      metadata: {
        bucketName: bucket,
        objectName,
        contentType: file.type,
        cacheControl: "3600",
      },
      onProgress: (sent, total) => onProgress?.(total ? sent / total : 0),
      onSuccess: () => resolve(),
      onError: (error) => {
        const status = (error as { originalResponse?: { getStatus(): number } }).originalResponse?.getStatus();
        if (status === 403 || status === 401) {
          reject(new MediaError("Uploads for this entry are closed, or your session expired. Refresh and try again."));
        } else if (status === 413) {
          reject(new MediaError("This file is too large to upload."));
        } else {
          reject(new MediaError("The upload failed. Check your connection and try again."));
        }
      },
    });
    signal?.addEventListener("abort", () => {
      void upload.abort(true);
      reject(new MediaError("Upload cancelled."));
    });
    upload.start();
  });
}

export const extensionFor = (mime: string) =>
  ({
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "video/mp4": "mp4",
    "video/quicktime": "mov",
    "video/webm": "webm",
  })[mime];
