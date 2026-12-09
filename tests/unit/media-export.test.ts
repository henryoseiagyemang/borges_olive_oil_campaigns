import { describe, expect, it } from "vitest";
import { PART_MAX_BYTES, planParts, safeFilename, toCsv, zipPathFor, type ManifestFile } from "@/modules/media/lib";

const MB = 1024 * 1024;
const file = (id: string, size: number) => ({ media_id: id, size_bytes: size });

describe("planParts", () => {
  it("packs files in order into parts under the cap", () => {
    const parts = planParts([file("a", 20 * MB), file("b", 20 * MB), file("c", 20 * MB), file("d", 1 * MB)]);
    expect(parts.map((p) => p.media_ids)).toEqual([["a", "b"], ["c", "d"]]);
    expect(parts.every((p) => p.bytes <= PART_MAX_BYTES)).toBe(true);
    expect(parts.map((p) => p.n)).toEqual([1, 2]);
  });
  it("gives an oversized single file its own part", () => {
    const parts = planParts([file("small", 1 * MB), file("huge", 48 * MB), file("tail", 1 * MB)]);
    expect(parts.map((p) => p.media_ids)).toEqual([["small"], ["huge"], ["tail"]]);
  });
  it("handles empty input", () => {
    expect(planParts([])).toEqual([]);
  });
});

const base: ManifestFile = {
  media_id: "m1",
  storage_path: "x",
  size_bytes: 1,
  mime_type: "image/jpeg",
  original_filename: "IMG 0001.JPG",
  campaign_slug: "mediterranean-moments",
  week_number: 3,
  theme_title: "Breakfast Rituals!",
  participant_number: "BRG-000042",
  full_name: "Ama Mensah",
  submission_title: "Toast",
  submission_status: "approved",
  uploaded_at: "2027-01-01T00:00:00Z",
};

describe("zip paths", () => {
  it("keeps the campaign/week/participant structure with safe names, unique within a ZIP", () => {
    const taken = new Set<string>();
    expect(zipPathFor(base, taken)).toBe("mediterranean-moments/week-03-breakfast-rituals/BRG-000042-ama-mensah/img-0001.jpg");
    expect(zipPathFor(base, taken)).toBe("mediterranean-moments/week-03-breakfast-rituals/BRG-000042-ama-mensah/img-0001-2.jpg");
  });
  it("strips path tricks from original filenames", () => {
    expect(safeFilename("../../etc/passwd")).toBe("passwd");
    expect(safeFilename("C:\\Users\\me\\holiday photo.jpeg")).toBe("holiday-photo.jpeg");
    expect(safeFilename("clip.MOV")).toBe("clip.mov");
  });
});

describe("toCsv", () => {
  it("quotes values and neutralises spreadsheet formulas", () => {
    const csv = toCsv([{ a: '=HYPERLINK("x")', b: "plain, with comma", c: 'say "hi"' }], ["a", "b", "c"]);
    expect(csv).toBe(`a,b,c\r\n"'=HYPERLINK(""x"")","plain, with comma","say ""hi"""\r\n`);
  });
});
