"use client";

import { MediaError } from "./errors";

const THUMB_EDGE = 640;
const MAX_IMAGE_EDGE = 3000;

type Encoded = { blob: Blob; width: number; height: number };

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new MediaError("Couldn't process the image."))), type, quality),
  );
}

function draw(source: CanvasImageSource, srcWidth: number, srcHeight: number, maxEdge: number) {
  const scale = Math.min(1, maxEdge / Math.max(srcWidth, srcHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(srcWidth * scale));
  canvas.height = Math.max(1, Math.round(srcHeight * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new MediaError("Your browser couldn't process the image.");
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** WebP thumbnail (falls back to the browser's default type, e.g. PNG on older Safari). */
async function encodeThumb(canvas: HTMLCanvasElement): Promise<Blob> {
  const blob = await canvasToBlob(canvas, "image/webp", 0.82);
  return blob.type === "image/webp" ? blob : canvasToBlob(canvas, "image/jpeg", 0.82);
}

export async function readImage(file: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new MediaError("We couldn't read this image. Use a JPG, PNG or WebP photo.");
  }
}

/** Thumbnail for a photo, plus its dimensions. */
export async function imageThumbnail(bitmap: ImageBitmap): Promise<Encoded> {
  const canvas = draw(bitmap, bitmap.width, bitmap.height, THUMB_EDGE);
  return { blob: await encodeThumb(canvas), width: bitmap.width, height: bitmap.height };
}

/**
 * Photos over the week's size limit are downscaled (max 3000px) and re-encoded
 * as JPEG so phone photos rarely get rejected.
 */
export async function fitImage(file: File, bitmap: ImageBitmap, maxBytes: number): Promise<Encoded & { resized: boolean }> {
  if (file.size <= maxBytes) return { blob: file, width: bitmap.width, height: bitmap.height, resized: false };
  for (const quality of [0.88, 0.8, 0.7]) {
    const canvas = draw(bitmap, bitmap.width, bitmap.height, MAX_IMAGE_EDGE);
    const blob = await canvasToBlob(canvas, "image/jpeg", quality);
    if (blob.size <= maxBytes) return { blob, width: canvas.width, height: canvas.height, resized: true };
  }
  throw new MediaError(`This photo is too large. Please use one under ${Math.round(maxBytes / 1024 / 1024)} MB.`);
}

/** Poster frame for a video (about 1 second in), as a thumbnail. */
export async function videoPoster(video: Blob): Promise<Encoded> {
  const url = URL.createObjectURL(video);
  try {
    const el = document.createElement("video");
    el.muted = true;
    el.playsInline = true;
    el.preload = "auto";
    el.src = url;
    await new Promise<void>((resolve, reject) => {
      el.onloadedmetadata = () => resolve();
      el.onerror = () => reject(new MediaError("Couldn't read the video to make a preview."));
    });
    await new Promise<void>((resolve) => {
      el.onseeked = () => resolve();
      el.currentTime = Math.min(1, (el.duration || 2) / 2);
    });
    const canvas = draw(el, el.videoWidth, el.videoHeight, THUMB_EDGE);
    return { blob: await encodeThumb(canvas), width: el.videoWidth, height: el.videoHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}
