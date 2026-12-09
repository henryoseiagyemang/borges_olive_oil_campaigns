import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import { buildXlsx } from "@/lib/xlsx";
import { toCsv } from "@/lib/csv";

const sheets = [
  {
    name: "Participants: week/1?",
    columns: ["participant_number", "full_name", "valid_votes", "note"],
    rows: [
      ["BRG-000001", "Ama Mensah", 12, 'Says "hello" & <waves>'],
      ["BRG-000002", "Kofi Boateng", 0, null],
    ],
  },
  { name: "By week", columns: ["week", "votes"], rows: [[1, 12]] },
];

describe("buildXlsx", () => {
  it("produces a valid OOXML package with escaped text, numeric cells and safe sheet names", () => {
    const bytes = buildXlsx(sheets);
    if (process.env.XLSX_OUT) writeFileSync(process.env.XLSX_OUT, bytes);
    const files = unzipSync(bytes);
    expect(Object.keys(files).sort()).toEqual([
      "[Content_Types].xml",
      "_rels/.rels",
      "xl/_rels/workbook.xml.rels",
      "xl/styles.xml",
      "xl/workbook.xml",
      "xl/worksheets/sheet1.xml",
      "xl/worksheets/sheet2.xml",
    ]);
    const workbook = strFromU8(files["xl/workbook.xml"]);
    expect(workbook).toContain('name="Participants  week 1"');
    const sheet = strFromU8(files["xl/worksheets/sheet1.xml"]);
    expect(sheet).toContain('<c r="C2"><v>12</v></c>');
    expect(sheet).toContain("Says &quot;hello&quot; &amp; &lt;waves&gt;");
    expect(sheet).toContain('state="frozen"');
  });
});

describe("toCsv", () => {
  it("keeps numbers numeric (including negatives) and protects text formulas", () => {
    expect(toCsv([{ a: -5, b: "-5", c: "=1+1" }], ["a", "b", "c"])).toBe("a,b,c\r\n-5,'-5,'=1+1\r\n");
  });
});
