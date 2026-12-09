import { describe, expect, it } from "vitest";
import { mimeMatches, sniffMime } from "@/lib/media/sniff";

const bytes = (...parts: (number[] | string)[]) =>
  new Uint8Array(parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)));

describe("sniffMime", () => {
  it.each([
    [bytes([0xff, 0xd8, 0xff, 0xe0]), "image/jpeg"],
    [bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), "image/png"],
    [bytes("RIFF", [0, 0, 0, 0], "WEBP"), "image/webp"],
    [bytes([0x1a, 0x45, 0xdf, 0xa3]), "video/webm"],
    [bytes([0, 0, 0, 0x20], "ftypisom"), "video/mp4"],
    [bytes([0, 0, 0, 0x14], "ftypqt  "), "video/quicktime"],
    [bytes("<html><script>"), null],
    [bytes("MZ", [0x90, 0]), null],
  ])("%#: detects %s", (input, expected) => {
    expect(sniffMime(input)).toBe(expected);
  });
});

describe("mimeMatches", () => {
  it("accepts exact matches and the MP4/MOV container family", () => {
    expect(mimeMatches("image/png", "image/png")).toBe(true);
    expect(mimeMatches("video/quicktime", "video/mp4")).toBe(true);
    expect(mimeMatches("video/mp4", "video/quicktime")).toBe(true);
  });
  it("rejects disguised files", () => {
    expect(mimeMatches("image/jpeg", "image/png")).toBe(false);
    expect(mimeMatches("video/mp4", null)).toBe(false);
    expect(mimeMatches("image/jpeg", "video/mp4")).toBe(false);
  });
});
