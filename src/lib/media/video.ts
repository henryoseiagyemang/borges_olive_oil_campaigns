"use client";

import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  Conversion,
  Input,
  Mp4OutputFormat,
  Output,
  Quality,
  WebMOutputFormat,
  canEncodeVideo,
} from "mediabunny";
import { MediaError } from "./errors";

/** Supabase Free caps files at 50 MB; aim lower so container overhead never tips us over. */
export const VIDEO_TARGET_BYTES = 45 * 1024 * 1024;
const HARD_LIMIT_BYTES = 50 * 1024 * 1024;
const MAX_EDGE = 1280; // 720p (landscape 1280×720, portrait 720×1280)
const RETRY_EDGE = 854; // 480p for the retry pass
const AUDIO_BUDGET_BPS = 256_000; // source audio is usually copied as-is (AAC ≤ 256 kbps)
const MIN_VIDEO_BPS = 600_000;
const MAX_VIDEO_BPS = 5_000_000;

export type PreparedVideo = {
  blob: Blob;
  durationSeconds: number;
  width: number;
  height: number;
  compressed: boolean;
};

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

async function sizeFor(width: number, height: number, maxEdge: number) {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return { width: even(width * scale), height: even(height * scale) };
}

/**
 * Checks a video's length and, if it's over the target size, re-encodes it in
 * the browser (WebCodecs via Mediabunny) to H.264 MP4, max 720p, with a bitrate
 * sized from its duration so the result lands under ~45 MB.
 *
 * Throws MediaError with a participant-friendly message when the video is too
 * long, unreadable, can't be encoded by this browser, or is still too large.
 */
export async function prepareVideo(
  file: File,
  {
    maxSeconds,
    onProgress,
    targetBytes = VIDEO_TARGET_BYTES,
  }: {
    maxSeconds: number;
    onProgress?: (fraction: number) => void;
    /** Overridable for tests; production uses the 45 MB default. */
    targetBytes?: number;
  },
): Promise<PreparedVideo> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    let duration: number;
    let track;
    try {
      duration = await input.computeDuration();
      track = await input.getPrimaryVideoTrack();
    } catch {
      throw new MediaError("We couldn't read this video. Try exporting it again as MP4 or MOV.");
    }
    if (!track) throw new MediaError("This file doesn't contain a video.");
    if (duration > maxSeconds + 0.5) {
      throw new MediaError(
        `This video is ${Math.round(duration)} seconds long. Please trim it to ${maxSeconds} seconds or less and try again.`,
      );
    }

    const width = track.displayWidth;
    const height = track.displayHeight;
    if (file.size <= targetBytes) {
      return { blob: file, durationSeconds: duration, width, height, compressed: false };
    }

    const budgetBps = Math.min(
      MAX_VIDEO_BPS,
      Math.max(MIN_VIDEO_BPS, (targetBytes * 8 * 0.96) / Math.max(duration, 1) - AUDIO_BUDGET_BPS),
    );

    // H.264/MP4 plays everywhere; VP9/WebM is the fallback where H.264 encoding isn't available.
    const probeQuality = new Quality({ bitrate: budgetBps });
    const probe = await sizeFor(width, height, MAX_EDGE);
    const canEncode = async (codec: "avc" | "vp9") =>
      typeof VideoEncoder !== "undefined" &&
      (await canEncodeVideo(codec, { width: probe.width, height: probe.height, quality: probeQuality }));
    const codec = (await canEncode("avc")) ? "avc" : (await canEncode("vp9")) ? "vp9" : null;
    if (!codec) {
      throw new MediaError(
        "Your browser can't shrink videos. Try the latest Chrome, Edge, Firefox or Safari, or upload a video under 45 MB.",
      );
    }
    const mime = codec === "avc" ? "video/mp4" : "video/webm";

    const encode = async (maxEdge: number, bitrate: number) => {
      const { width: outWidth, height: outHeight } = await sizeFor(width, height, maxEdge);
      const output = new Output({
        format: codec === "avc" ? new Mp4OutputFormat({ fastStart: "in-memory" }) : new WebMOutputFormat(),
        target: new BufferTarget(),
      });
      const conversion = await Conversion.init({
        input,
        output,
        video: {
          width: outWidth,
          height: outHeight,
          fit: "contain",
          codec,
          // Constant bitrate keeps the output size predictable under the hard storage cap.
          quality: new Quality({ bitrate: Math.round(bitrate), bitrateMode: "constant" }),
          forceTranscode: true,
        },
        // Audio: copied when the container allows it (typical phone AAC into MP4); otherwise transcoded with defaults.
      });
      if (!conversion.isValid) {
        throw new MediaError("We couldn't convert this video in your browser. Try exporting it as MP4 first.");
      }
      conversion.onProgress = (p) => onProgress?.(Math.min(1, Math.max(0, p)));
      await conversion.execute();
      const buffer = output.target.buffer;
      if (!buffer) throw new MediaError("Video conversion failed. Please try again.");
      return { blob: new Blob([buffer], { type: mime }), width: outWidth, height: outHeight };
    };

    // First pass at 720p. Hard-to-compress footage (water, confetti, low light) can overshoot,
    // so one retry scales the bitrate by the overshoot and drops to 480p.
    let result = await encode(MAX_EDGE, budgetBps);
    if (result.blob.size > targetBytes) {
      const ratio = targetBytes / result.blob.size;
      result = await encode(RETRY_EDGE, Math.max(MIN_VIDEO_BPS / 2, budgetBps * ratio * 0.85));
    }
    if (result.blob.size > HARD_LIMIT_BYTES || result.blob.size > targetBytes * 1.15) {
      throw new MediaError("This video is still too large after compression. Please trim it and try again.");
    }
    return { blob: result.blob, durationSeconds: duration, width: result.width, height: result.height, compressed: true };
  } finally {
    input.dispose();
  }
}
