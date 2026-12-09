/**
 * Identifies a file's real type from its first bytes (magic numbers), so a
 * renamed .exe or HTML file can't pose as a photo or video.
 */
export function sniffMime(bytes: Uint8Array): string | null {
  const at = (i: number, ...sig: number[]) => sig.every((b, j) => bytes[i + j] === b);
  const ascii = (i: number, s: string) => [...s].every((c, j) => bytes[i + j] === c.charCodeAt(0));

  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (ascii(0, "RIFF") && ascii(8, "WEBP")) return "image/webp";
  if (at(0, 0x1a, 0x45, 0xdf, 0xa3)) return "video/webm";
  if (ascii(4, "ftyp")) {
    const brand = String.fromCharCode(...bytes.slice(8, 12));
    return brand === "qt  " ? "video/quicktime" : "video/mp4";
  }
  return null;
}

/** True when the sniffed type is acceptable for the declared type (MOV/MP4 share a container family). */
export function mimeMatches(declared: string, sniffed: string | null) {
  if (!sniffed) return false;
  if (declared === sniffed) return true;
  const videoMp4Family = ["video/mp4", "video/quicktime"];
  return videoMp4Family.includes(declared) && videoMp4Family.includes(sniffed);
}
