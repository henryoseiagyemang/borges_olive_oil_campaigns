/** CSV with RFC 4180 quoting and spreadsheet formula-injection protection. */
const csvCell = (v: unknown) => {
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  const s = String(v ?? "");
  // Neutralise spreadsheet formula injection and quote when needed.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function toCsv(rows: Record<string, unknown>[], columns: string[]) {
  return [columns.join(","), ...rows.map((r) => columns.map((c) => csvCell(r[c])).join(","))].join("\r\n") + "\r\n";
}
