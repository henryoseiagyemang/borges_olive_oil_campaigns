/** Pure helpers for media exports (planning parts, naming files). Unit-tested. */

/** Each ZIP part stays under the Supabase Free plan's 50 MB stored-file cap. */
export const PART_MAX_BYTES = 45 * 1024 * 1024;
export const EXPORT_TTL_DAYS = 7;

export type ManifestFile = {
  media_id: string;
  storage_path: string;
  size_bytes: number;
  mime_type: string;
  original_filename: string;
  campaign_slug: string;
  week_number: number;
  theme_title: string;
  participant_number: string;
  full_name: string;
  submission_title: string;
  submission_status: string;
  uploaded_at: string;
};

export type ExportPart = {
  n: number;
  media_ids: string[];
  bytes: number;
  status: "pending" | "done";
  path: string | null;
  size: number | null;
};

const ZIP_OVERHEAD_PER_FILE = 200; // headers + central directory entry (approx.)

/**
 * Packs files into parts in manifest order (so a participant's files stay
 * together where possible). A single file larger than the cap gets its own
 * part (uploads are limited to 50 MB, so that part still fits).
 */
export function planParts(files: Pick<ManifestFile, "media_id" | "size_bytes">[], max = PART_MAX_BYTES): ExportPart[] {
  const parts: ExportPart[] = [];
  let current: ExportPart | null = null;
  for (const f of files) {
    const cost = Number(f.size_bytes) + ZIP_OVERHEAD_PER_FILE;
    if (!current || (current.media_ids.length > 0 && current.bytes + cost > max)) {
      current = { n: parts.length + 1, media_ids: [], bytes: 0, status: "pending", path: null, size: null };
      parts.push(current);
    }
    current.media_ids.push(f.media_id);
    current.bytes += cost;
  }
  return parts;
}

export const slug = (value: string, max = 60) =>
  value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max) || "untitled";

/** Safe file name (keeps a short extension), with any directory parts removed. */
export function safeFilename(name: string) {
  const leaf = name.split(/[\\/]/).pop() ?? "";
  const match = leaf.match(/^(.*)\.([A-Za-z0-9]{1,5})$/);
  const base = match ? match[1] : leaf;
  const ext = match ? match[2].toLowerCase() : "";
  return `${slug(base, 80)}${ext ? `.${ext}` : ""}`;
}

/** campaign/week-01-theme/BRG-000123-name/file.jpg — unique within a ZIP. */
export function zipPathFor(f: ManifestFile, taken: Set<string>) {
  const dir = [
    slug(f.campaign_slug),
    `week-${String(f.week_number).padStart(2, "0")}-${slug(f.theme_title, 40)}`,
    `${f.participant_number}-${slug(f.full_name, 40)}`,
  ].join("/");
  const file = safeFilename(f.original_filename);
  let candidate = `${dir}/${file}`;
  let i = 2;
  while (taken.has(candidate)) {
    const dot = file.lastIndexOf(".");
    candidate = dot > 0 ? `${dir}/${file.slice(0, dot)}-${i}${file.slice(dot)}` : `${dir}/${file}-${i}`;
    i++;
  }
  taken.add(candidate);
  return candidate;
}

const csvCell = (v: unknown) => {
  const s = String(v ?? "");
  // Neutralise spreadsheet formula injection and quote when needed.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function toCsv(rows: Record<string, unknown>[], columns: string[]) {
  return [columns.join(","), ...rows.map((r) => columns.map((c) => csvCell(r[c])).join(","))].join("\r\n") + "\r\n";
}
