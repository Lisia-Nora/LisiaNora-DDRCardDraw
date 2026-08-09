import Papa from "papaparse";

export const ULTRASTAR_EXPORT_FIELDS = [
  "Title",
  "Artist",
  "CreatorName",
  "Year",
  "Language",
  "Genre",
  "Duration",
  "Hash",
  "Duet",
] as const;

export type UltraStarExportField = (typeof ULTRASTAR_EXPORT_FIELDS)[number];
export type UltraStarExportRow = Record<UltraStarExportField, string>;

export interface UltraStarParseResult {
  rows: UltraStarExportRow[];
  parseErrors: Papa.ParseError[];
  invalidHeaders: string[];
}

function unwrapExportValue(value: string | undefined): string {
  if (!value) return "";
  const trimmed = value.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed.slice(1, -1).replaceAll('""', '"').trim();
  }
  return trimmed;
}

export function parseUltraStarExport(csv: string): UltraStarParseResult {
  const parsed = Papa.parse<Record<string, string>>(csv, {
    delimiter: "~",
    header: true,
    skipEmptyLines: true,
  });
  const fields = new Set(parsed.meta.fields || []);
  const invalidHeaders = ULTRASTAR_EXPORT_FIELDS.filter(
    (field) => !fields.has(field),
  );
  const rows = parsed.data.map((rawRow) => {
    return Object.fromEntries(
      ULTRASTAR_EXPORT_FIELDS.map((field) => [
        field,
        unwrapExportValue(rawRow[field]),
      ]),
    ) as UltraStarExportRow;
  });
  return { rows, parseErrors: parsed.errors, invalidHeaders };
}

export function ultraStarRowQuality(row: UltraStarExportRow): number {
  let score = 0;
  for (const field of [
    "Title",
    "Artist",
    "CreatorName",
    "Year",
    "Language",
    "Genre",
  ] as const) {
    if (row[field]) score += 1;
  }
  if (Number(row.Duration) > 0) score += 1;
  return score;
}

function ultraStarContentKey(row: UltraStarExportRow): string | null {
  if (!row.Title || !row.Artist) return null;
  return ULTRASTAR_EXPORT_FIELDS.filter((field) => field !== "Hash")
    .map((field) => row[field].normalize("NFKC").toLocaleLowerCase("en"))
    .join("\u0000");
}

export function deduplicateUltraStarRows(rows: UltraStarExportRow[]) {
  const selectedByHash = new Map<string, UltraStarExportRow>();
  const duplicates = new Map<string, UltraStarExportRow[]>();

  for (const row of rows) {
    const hash = row.Hash.toUpperCase();
    row.Hash = hash;
    const current = selectedByHash.get(hash);
    if (!current) {
      selectedByHash.set(hash, row);
      continue;
    }
    const group = duplicates.get(hash) || [current];
    group.push(row);
    duplicates.set(hash, group);
    if (ultraStarRowQuality(row) > ultraStarRowQuality(current)) {
      selectedByHash.set(hash, row);
    }
  }

  const selectedByContent = new Map<string, UltraStarExportRow>();
  const duplicateSongs = new Map<string, UltraStarExportRow[]>();
  for (const row of selectedByHash.values()) {
    const contentKey = ultraStarContentKey(row);
    if (!contentKey) {
      selectedByContent.set(`incomplete:${row.Hash}`, row);
      continue;
    }
    const current = selectedByContent.get(contentKey);
    if (!current) {
      selectedByContent.set(contentKey, row);
      continue;
    }
    const group = duplicateSongs.get(contentKey) || [current];
    group.push(row);
    duplicateSongs.set(contentKey, group);
    if (row.Hash.localeCompare(current.Hash) < 0) {
      selectedByContent.set(contentKey, row);
    }
  }

  return {
    rows: Array.from(selectedByContent.values()),
    duplicates: Array.from(duplicates, ([hash, values]) => ({ hash, values })),
    duplicateSongs: Array.from(duplicateSongs.values()),
  };
}
