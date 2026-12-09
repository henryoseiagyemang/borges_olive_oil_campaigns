/**
 * Runs in real (headless) Chromium via Vitest browser mode, so WebCodecs and
 * Mediabunny behave exactly as for participants. Playwright's Chromium has no
 * H.264 encoder, which also exercises the VP9/WebM fallback path.
 */
import { describe, expect, it } from "vitest";
import { BufferTarget, CanvasSource, Output, Quality, WebMOutputFormat } from "mediabunny";
import { prepareVideo } from "@/lib/media/video";
import { MediaError } from "@/lib/media/errors";

/**
 * Builds a camera-like test clip: a moving gradient, moving shapes and light
 * grain, encoded at a deliberately high bitrate so it's "too big".
 */
async function makeVideo(seconds: number, width = 1920, height = 1080, bitrate = 20_000_000): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const output = new Output({ format: new WebMOutputFormat(), target: new BufferTarget() });
  const source = new CanvasSource(canvas, { codec: "vp9", quality: new Quality({ bitrate }) });
  output.addVideoTrack(source, { frameRate: 30 });
  await output.start();
  const grain = ctx.createImageData(width, height);
  for (let frame = 0; frame < seconds * 30; frame++) {
    // Fresh sensor-like grain every frame keeps the source genuinely heavy.
    for (let i = 3; i < grain.data.length; i += 4) grain.data[i] = (Math.random() * 70) | 0;
    const t = frame / 30;
    const g = ctx.createLinearGradient(0, 0, width, height);
    g.addColorStop(0, `hsl(${(t * 60) % 360} 80% 55%)`);
    g.addColorStop(1, `hsl(${(t * 60 + 140) % 360} 70% 35%)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
    for (let k = 0; k < 12; k++) {
      ctx.fillStyle = `hsl(${k * 30} 90% 60%)`;
      ctx.beginPath();
      ctx.arc((width / 12) * k + Math.sin(t * 2 + k) * 120, height / 2 + Math.cos(t * 3 + k) * 300, 60 + k * 4, 0, Math.PI * 2);
      ctx.fill();
    }
    const layer = document.createElement("canvas");
    layer.width = width;
    layer.height = height;
    layer.getContext("2d")!.putImageData(grain, 0, 0);
    ctx.drawImage(layer, 0, 0);
    await source.add(t, 1 / 30);
  }
  await output.finalize();
  return new File([output.target.buffer!], "clip.webm", { type: "video/webm" });
}

describe("prepareVideo (browser)", () => {
  it("compresses a large video under the target, max 720p, with progress", async () => {
    const file = await makeVideo(4);
    // Same budget a 90 s clip gets in production (~2 Mbps video): 45 MB × 8 / 90 s ≈ 4 Mbps, minus headroom.
    const target = Math.round(((2_000_000 + 256_000) * 4) / 8 / 0.96);
    expect(file.size).toBeGreaterThan(target);
    const progress: number[] = [];
    const result = await prepareVideo(file, { maxSeconds: 90, targetBytes: target, onProgress: (p) => progress.push(p) });

    console.log(`source ${file.size} → output ${result.blob.size} (target ${target}) ${result.blob.type} ${result.width}x${result.height}`);
    expect(result.compressed).toBe(true);
    expect(result.blob.size).toBeLessThan(file.size);
    expect(result.blob.size).toBeLessThanOrEqual(target * 1.15);
    expect(Math.max(result.width, result.height)).toBeLessThanOrEqual(1280);
    expect(result.width % 2).toBe(0);
    expect(["video/mp4", "video/webm"]).toContain(result.blob.type);
    expect(result.durationSeconds).toBeGreaterThan(2.5);
    expect(progress.at(-1)).toBeGreaterThan(0.9);
  }, 120_000);

  it("uploads small videos untouched", async () => {
    const file = await makeVideo(1, 320, 240);
    const result = await prepareVideo(file, { maxSeconds: 90 });
    expect(result.compressed).toBe(false);
    expect(result.blob).toBe(file);
  }, 60_000);

  it("rejects videos longer than the week allows, with a clear message", async () => {
    const file = await makeVideo(3, 320, 240);
    await expect(prepareVideo(file, { maxSeconds: 2 })).rejects.toThrowError(MediaError);
    await expect(prepareVideo(file, { maxSeconds: 2 })).rejects.toThrow(/trim it to 2 seconds/);
  }, 60_000);

  it("rejects files that aren't videos", async () => {
    const file = new File([new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])], "fake.mp4", { type: "video/mp4" });
    await expect(prepareVideo(file, { maxSeconds: 90 })).rejects.toThrowError(MediaError);
  });
});
