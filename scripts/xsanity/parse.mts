import { createHash } from "node:crypto";

import type { Chart } from "../../src/models/SongData.ts";

export const XSANITY_MAX_LEVEL = 29;

export const CUT_FLAGS = {
  SHORTCUT: "cut:1",
  ARCADE: "cut:2",
  REMIX: "cut:3",
  FULLSONG: "cut:4",
} as const;

export type CutFlag = (typeof CUT_FLAGS)[keyof typeof CUT_FLAGS];

export interface ParsedSongMetadata {
  title: string;
  titleTranslation?: string;
  artist: string;
  artistTranslation?: string;
  genre?: string;
  bpm: string;
  cut: CutFlag;
  imageCandidates: string[];
}

export interface SimfileSource {
  name: string;
  contents: string;
}

export interface SkippedChart {
  source: string;
  mode: string;
  meter?: number;
  description: string;
  chartName: string;
  reason:
    | "excluded-marker"
    | "unsupported-mode"
    | "invalid-meter"
    | "over-level-limit"
    | "ambiguous-coop";
}

export interface ParsedCharts {
  charts: Chart[];
  skipped: SkippedChart[];
  duplicateCount: number;
}

const excludedChartMarker = /(?:quest|hidden|unreleased)/i;
const coopMarker = /co[\s-]?op/i;
const supportedCoopModes = new Set([
  "pump-double-p",
  "pump-routine",
  "pump-couple",
  "pump-double-dp",
]);

/** Remove encoding noise found in a few XSanity simfiles. */
export function normalizeSimfileSource(source: string) {
  return source
    .replace(/^\uFEFF/, "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/\r\n?/g, "\n");
}

export function readTag(source: string, tag: string): string {
  const match = new RegExp(`#${tag}:([\\s\\S]*?);`, "i").exec(source);
  return match?.[1].trim() ?? "";
}

function cleanOptional(value: string) {
  return value || undefined;
}

function bpmFromDisplayTag(displayBpm: string) {
  if (!displayBpm || displayBpm === "*") return undefined;
  const values = displayBpm
    .split(":")
    .map(Number)
    .filter((value) => Number.isFinite(value) && value > 0);
  if (!values.length) return undefined;
  return values.map((value) => Math.round(value)).join("-");
}

function bpmFromChanges(bpms: string) {
  const values = [...bpms.matchAll(/=\s*(-?\d+(?:\.\d+)?)/g)]
    .map((match) => Number(match[1]))
    // XSanity uses very large BPM values as timing gimmick sentinels.
    .filter((value) => Number.isFinite(value) && value > 0 && value <= 1000);
  if (!values.length) return "???";
  const min = Math.round(Math.min(...values));
  const max = Math.round(Math.max(...values));
  return min === max ? min.toString() : `${min}-${max}`;
}

export function classifySongCut(header: string, locationHint = ""): CutFlag {
  const songType = readTag(header, "SONGTYPE").toUpperCase();
  if (songType in CUT_FLAGS) {
    return CUT_FLAGS[songType as keyof typeof CUT_FLAGS];
  }

  const subtitle = readTag(header, "SUBTITLE");
  const strongHint = `${locationHint}\n${subtitle}`;
  if (/\[short cut\]|\bshort[ -]?cut\b/i.test(strongHint)) {
    return CUT_FLAGS.SHORTCUT;
  }
  if (/\[full song\]|\(full song\)|-\s*full song\s*-/i.test(strongHint)) {
    return CUT_FLAGS.FULLSONG;
  }
  // Avoid treating every song whose proper title contains "remix" as a PIU
  // Remix cut. The bracketed source-directory marker is unambiguous.
  if (/\[remix\]/i.test(locationHint)) {
    return CUT_FLAGS.REMIX;
  }

  // SPECIAL is used by many ordinary PRO/PRO2 songs, and missing SONGTYPE is
  // common in older packs. Both are safest as the normal arcade cut.
  return CUT_FLAGS.ARCADE;
}

export function parseSongMetadata(
  source: string,
  locationHint = "",
): ParsedSongMetadata {
  const normalized = normalizeSimfileSource(source);
  const header = normalized.split(/#NOTEDATA\s*:\s*;/i, 1)[0];
  const displayBpm = bpmFromDisplayTag(readTag(header, "DISPLAYBPM"));
  const imageCandidates = ["JACKET", "BANNER", "BACKGROUND"]
    .map((tag) => readTag(header, tag))
    .filter(Boolean);

  return {
    title: readTag(header, "TITLE"),
    titleTranslation: cleanOptional(readTag(header, "TITLETRANSLIT")),
    artist: readTag(header, "ARTIST"),
    artistTranslation: cleanOptional(readTag(header, "ARTISTTRANSLIT")),
    genre: cleanOptional(readTag(header, "GENRE")),
    bpm: displayBpm ?? bpmFromChanges(readTag(header, "BPMS")),
    cut: classifySongCut(header, locationHint),
    imageCandidates,
  };
}

function parseIntegerTag(source: string, tag: string) {
  const value = Number.parseInt(readTag(source, tag), 10);
  return Number.isFinite(value) ? value : undefined;
}

function inferCoopPlayers(text: string, playersTag: number | undefined) {
  if (playersTag && playersTag >= 2 && playersTag <= 5) return playersTag;
  const afterCoop = /co[\s-]?op\s*x?\s*0?([2-5])/i.exec(text);
  if (afterCoop) return Number(afterCoop[1]);
  const beforeCoop = /\b([2-5])\s*p\s*co[\s-]?op/i.exec(text);
  return beforeCoop ? Number(beforeCoop[1]) : undefined;
}

function inferCoopLevel(meter: number, description: string, chartName: string) {
  if (meter >= 1 && meter <= XSANITY_MAX_LEVEL) return meter;

  const candidates = [description, chartName];
  const patterns = [
    /\b(?:s|d|dp|single|double)\s*(?:lv\.?\s*)?0?([1-2]?\d)\b/i,
    /\b(?:lv\.?|level)\s*0?([1-2]?\d)\b/i,
    /\b[2-5]\s*p\s*co[\s-]?op\s*0?([1-2]?\d)\b/i,
    /\bco[\s-]?op\s+(?!x)0?([1-2]?\d)\b/i,
  ];
  for (const candidate of candidates) {
    for (const pattern of patterns) {
      const match = pattern.exec(candidate);
      if (!match) continue;
      const level = Number(match[1]);
      if (level >= 1 && level <= XSANITY_MAX_LEVEL) return level;
    }
  }
  return undefined;
}

function makeSkipped(
  source: string,
  mode: string,
  meter: number | undefined,
  description: string,
  chartName: string,
  reason: SkippedChart["reason"],
): SkippedChart {
  return { source, mode, meter, description, chartName, reason };
}

function parseChartBlock(
  block: string,
  sourceName: string,
): Chart | SkippedChart {
  const metadata = block.split(/#NOTES\s*:/i, 1)[0];
  const mode = readTag(metadata, "STEPSTYPE").toLowerCase();
  const meter = parseIntegerTag(metadata, "METER");
  const description = readTag(metadata, "DESCRIPTION");
  const chartName = readTag(metadata, "CHARTNAME");
  const labelType = readTag(metadata, "LABELTYPE");
  const identifyingText = [description, chartName, labelType].join(" ");
  const sourceIsUnreleased = /(?:^|[\\/])unreleased\.ssc(?:\.ext)?$/i.test(
    sourceName,
  );

  if (excludedChartMarker.test(identifyingText) || sourceIsUnreleased) {
    return makeSkipped(
      sourceName,
      mode,
      meter,
      description,
      chartName,
      "excluded-marker",
    );
  }
  if (!meter || meter < 1) {
    return makeSkipped(
      sourceName,
      mode,
      meter,
      description,
      chartName,
      "invalid-meter",
    );
  }

  let chart: Chart | undefined;
  if (mode === "pump-single") {
    chart = { style: "solo", diffClass: "S", lvl: meter };
  } else if (mode === "pump-double") {
    chart = { style: "solo", diffClass: "D", lvl: meter };
  } else if (supportedCoopModes.has(mode) && coopMarker.test(identifyingText)) {
    const players = inferCoopPlayers(
      identifyingText,
      parseIntegerTag(metadata, "PLAYERS"),
    );
    const level = inferCoopLevel(meter, description, chartName);
    if (!players || !level) {
      return makeSkipped(
        sourceName,
        mode,
        meter,
        description,
        chartName,
        "ambiguous-coop",
      );
    }
    chart = { style: "coop", diffClass: `C${players}`, lvl: level };
  } else {
    return makeSkipped(
      sourceName,
      mode,
      meter,
      description,
      chartName,
      "unsupported-mode",
    );
  }

  if (chart.lvl > XSANITY_MAX_LEVEL) {
    return makeSkipped(
      sourceName,
      mode,
      meter,
      description,
      chartName,
      "over-level-limit",
    );
  }

  const author = readTag(metadata, "CREDIT");
  if (author) chart.author = author;
  const extras = [chartName, description].filter(
    (value, index, values) => value && values.indexOf(value) === index,
  );
  if (extras.length) chart.extras = extras;
  return chart;
}

export function parseXSanityCharts(sources: SimfileSource[]): ParsedCharts {
  const charts: Chart[] = [];
  const skipped: SkippedChart[] = [];
  const fingerprints = new Set<string>();
  let duplicateCount = 0;

  for (const source of sources) {
    const normalized = normalizeSimfileSource(source.contents);
    const blocks = normalized.split(/#NOTEDATA\s*:\s*;/i).slice(1);
    for (const block of blocks) {
      const fingerprint = createHash("sha1")
        .update(block.replace(/\s+/g, " ").trim())
        .digest("hex");
      if (fingerprints.has(fingerprint)) {
        duplicateCount += 1;
        continue;
      }
      fingerprints.add(fingerprint);
      const parsed = parseChartBlock(block, source.name);
      if ("reason" in parsed) skipped.push(parsed);
      else charts.push(parsed);
    }
  }

  return { charts, skipped, duplicateCount };
}
