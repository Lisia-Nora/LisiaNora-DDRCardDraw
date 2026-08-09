import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
} from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { Jimp, ResizeStrategy } from "jimp";
import PQueue from "p-queue";
import sanitize from "sanitize-filename";

import type { GameData, Song } from "../src/models/SongData.ts";
import { sortSongs, writeJsonData } from "./utils.mts";
import {
  CUT_FLAGS,
  parseSongMetadata,
  parseXSanityCharts,
  type SkippedChart,
  type SimfileSource,
} from "./xsanity/parse.mts";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const excludedFolders = new Set(["00.BASIC MODE", "PLACEHOLDER", "WM"]);
const imageExtensions = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp"]);
const jacketWidth = 200;
const collator = new Intl.Collator("en", {
  numeric: true,
  sensitivity: "base",
});

interface SongUnit {
  folder: string;
  containerDir: string;
  mainFile: string;
  relativeKey: string;
}

interface ImportStats {
  discoveredSongs: number;
  importedSongs: number;
  songsWithoutCharts: number;
  rawChartFiles: number;
  importedCharts: number;
  duplicateCharts: number;
  missingImages: string[];
  skippedCharts: SkippedChart[];
}

function sortedEntries(dir: string) {
  return readdirSync(dir, { withFileTypes: true }).sort((left, right) =>
    collator.compare(left.name, right.name),
  );
}

function isMainSsc(filename: string) {
  return extname(filename).toLowerCase() === ".ssc";
}

function discoverSongUnits(songsRoot: string) {
  const units: SongUnit[] = [];
  const folders: string[] = [];

  for (const pack of sortedEntries(songsRoot)) {
    if (!pack.isDirectory() || excludedFolders.has(pack.name)) continue;
    const packDir = join(songsRoot, pack.name);
    folders.push(pack.name);

    // NTR Squad has one valid song directly in the pack root.
    for (const entry of sortedEntries(packDir)) {
      if (!entry.isFile() || !isMainSsc(entry.name)) continue;
      const mainFile = join(packDir, entry.name);
      units.push({
        folder: pack.name,
        containerDir: packDir,
        mainFile,
        relativeKey: relative(songsRoot, mainFile).replace(/\\/g, "/"),
      });
    }

    for (const songDirEntry of sortedEntries(packDir)) {
      if (!songDirEntry.isDirectory()) continue;
      const songDir = join(packDir, songDirEntry.name);
      const candidates = sortedEntries(songDir)
        .filter((entry) => entry.isFile() && isMainSsc(entry.name))
        .map((entry) => join(songDir, entry.name));
      if (!candidates.length) continue;

      if (candidates.length > 1) {
        console.warn(
          `[XSanity] Multiple main SSC files in ${songDir}; using the largest one.`,
        );
        candidates.sort(
          (left, right) => statSync(right).size - statSync(left).size,
        );
      }
      units.push({
        folder: pack.name,
        containerDir: songDir,
        mainFile: candidates[0],
        relativeKey: relative(songsRoot, songDir).replace(/\\/g, "/"),
      });
    }
  }

  return { units, folders };
}

function findExtensionSources(containerDir: string): string[] {
  return sortedEntries(containerDir)
    .filter(
      (entry) =>
        entry.isFile() && entry.name.toLowerCase().endsWith(".ssc.ext"),
    )
    .map((entry) => join(containerDir, entry.name));
}

function findJacketSource(containerDir: string, candidates: string[]) {
  for (const candidate of candidates) {
    const target = resolve(containerDir, candidate.replace(/[\\/]/g, "\\"));
    if (existsSync(target) && statSync(target).isFile()) return target;
  }
  const fallback = sortedEntries(containerDir).find(
    (entry) =>
      entry.isFile() && imageExtensions.has(extname(entry.name).toLowerCase()),
  );
  return fallback ? join(containerDir, fallback.name) : undefined;
}

function safeSegment(value: string) {
  return sanitize(value).replaceAll("#", "").replaceAll("+", " ") || "song";
}

function jacketDestination(unit: SongUnit) {
  const hash = createHash("sha1")
    .update(unit.relativeKey)
    .digest("hex")
    .slice(0, 10);
  const base = safeSegment(
    unit.relativeKey
      .split("/")
      .at(-1)
      ?.replace(/\.ssc$/i, "") ?? "song",
  ).slice(0, 90);
  return `xsanity/${safeSegment(unit.folder)}/${base}-${hash}.jpg`;
}

async function writeJacket(source: string, relativeDestination: string) {
  const destination = resolve(
    scriptDir,
    "../src/assets/jackets",
    relativeDestination,
  ) as `${string}.jpg`;
  if (existsSync(destination)) {
    const sourceMtime = statSync(source).mtimeMs;
    const destinationMtime = statSync(destination).mtimeMs;
    if (destinationMtime >= sourceMtime) {
      const existingImage = await Jimp.read(destination);
      if (existingImage.bitmap.width === jacketWidth) return;
    }
  }
  mkdirSync(dirname(destination), { recursive: true });
  const image = await Jimp.read(source);
  await image
    .resize({ w: jacketWidth, mode: ResizeStrategy.BILINEAR })
    .write(destination, { quality: 80 });
}

function incrementCounter(counters: Map<string, number>, key: string) {
  counters.set(key, (counters.get(key) ?? 0) + 1);
}

function printStats(stats: ImportStats) {
  console.log("\nXSanity import summary");
  console.log(`  discovered logical songs: ${stats.discoveredSongs}`);
  console.log(`  imported songs: ${stats.importedSongs}`);
  console.log(`  songs without accepted charts: ${stats.songsWithoutCharts}`);
  console.log(`  parsed chart files: ${stats.rawChartFiles}`);
  console.log(`  imported charts: ${stats.importedCharts}`);
  console.log(`  exact duplicate charts removed: ${stats.duplicateCharts}`);

  const skippedByReason = new Map<string, number>();
  for (const skipped of stats.skippedCharts) {
    incrementCounter(skippedByReason, skipped.reason);
  }
  console.log("  skipped charts:");
  for (const [reason, count] of [...skippedByReason].sort()) {
    console.log(`    ${reason}: ${count}`);
  }
  if (stats.missingImages.length) {
    console.log(`  missing images: ${stats.missingImages.length}`);
    for (const song of stats.missingImages.slice(0, 20)) {
      console.log(`    ${song}`);
    }
  }
}

const inputArg = process.argv.slice(2).find((arg) => !arg.startsWith("--"));
const skipImages = process.argv.includes("--skip-images");
if (!inputArg) {
  console.error(
    "Usage: npm run import:xsanity -- path/to/XSanity-or-Songs [--skip-images]",
  );
  process.exit(1);
}

let songsRoot = resolve(inputArg);
if (existsSync(join(songsRoot, "Songs"))) songsRoot = join(songsRoot, "Songs");
if (!existsSync(songsRoot) || !statSync(songsRoot).isDirectory()) {
  console.error(`XSanity Songs directory does not exist: ${songsRoot}`);
  process.exit(1);
}

const { units, folders } = discoverSongUnits(songsRoot);
const stats: ImportStats = {
  discoveredSongs: units.length,
  importedSongs: 0,
  songsWithoutCharts: 0,
  rawChartFiles: 0,
  importedCharts: 0,
  duplicateCharts: 0,
  missingImages: [],
  skippedCharts: [],
};
const songs: Song[] = [];
const imageQueue = new PQueue({ concurrency: 8 });
const imageJobs: Promise<unknown>[] = [];

for (const unit of units) {
  const mainContents = readFileSync(unit.mainFile, "utf8");
  const metadata = parseSongMetadata(mainContents, unit.relativeKey);
  const extensionFiles = findExtensionSources(unit.containerDir);
  const chartSources: SimfileSource[] = [
    { name: unit.mainFile, contents: mainContents },
    ...extensionFiles.map((filename) => ({
      name: filename,
      contents: readFileSync(filename, "utf8"),
    })),
  ];
  stats.rawChartFiles += chartSources.length;

  const parsed = parseXSanityCharts(chartSources);
  stats.skippedCharts.push(...parsed.skipped);
  stats.duplicateCharts += parsed.duplicateCount;
  if (!parsed.charts.length) {
    stats.songsWithoutCharts += 1;
    continue;
  }

  const jacketSource = findJacketSource(
    unit.containerDir,
    metadata.imageCandidates,
  );
  if (!jacketSource) {
    stats.missingImages.push(unit.relativeKey);
    continue;
  }
  const jacket = jacketDestination(unit);
  if (!skipImages) {
    imageJobs.push(imageQueue.add(() => writeJacket(jacketSource, jacket)));
  }

  songs.push({
    id: `xsanity:${unit.relativeKey}`,
    name:
      metadata.title || safeSegment(unit.relativeKey.split("/").at(-1) ?? ""),
    name_translation: metadata.titleTranslation,
    artist: metadata.artist || "???",
    artist_translation: metadata.artistTranslation,
    genre: metadata.genre,
    bpm: metadata.bpm,
    folder: unit.folder,
    flags: [metadata.cut],
    charts: parsed.charts,
    jacket,
  });
  stats.importedCharts += parsed.charts.length;
}

const imageResults = await Promise.allSettled(imageJobs);
const imageErrors = imageResults.filter(
  (result) => result.status === "rejected",
);
if (imageErrors.length) {
  for (const error of imageErrors.slice(0, 20)) console.error(error.reason);
  throw new Error(`Failed to process ${imageErrors.length} XSanity jackets`);
}

stats.importedSongs = songs.length;
if (stats.missingImages.length) {
  printStats(stats);
  throw new Error(
    "XSanity import stopped because some songs have no jacket source",
  );
}

const difficulties = [
  { key: "S", color: "#ff5400" },
  { key: "D", color: "#00881a" },
  { key: "C2", color: "#f2c219" },
  { key: "C3", color: "#f2c219" },
  { key: "C4", color: "#f2c219" },
  { key: "C5", color: "#f2c219" },
];
const meta: GameData["meta"] = {
  styles: ["solo", "coop"],
  difficulties,
  flags: Object.values(CUT_FLAGS),
  folders,
  lastUpdated: Date.now(),
};
const gameData: GameData = {
  meta,
  defaults: {
    style: "solo",
    difficulties: ["S", "D"],
    flags: [CUT_FLAGS.ARCADE],
    folders,
    lowerLvlBound: 1,
    upperLvlBound: 29,
  },
  i18n: {
    en: {
      name: "XSanity",
      solo: "Solo",
      coop: "Co-Op",
      S: "Single",
      D: "Double",
      C2: "Co-Op 2P",
      C3: "Co-Op 3P",
      C4: "Co-Op 4P",
      C5: "Co-Op 5P",
      "cut:1": "Short Cut",
      "cut:2": "Arcade Cut",
      "cut:3": "Remix",
      "cut:4": "Full Song",
      $abbr: {
        S: "S",
        D: "D",
        C2: "C2",
        C3: "C3",
        C4: "C4",
        C5: "C5",
      },
    },
  },
  songs: sortSongs(songs, meta),
};

await writeJsonData(
  gameData,
  resolve(scriptDir, "../src/songs/xsanity.json"),
  Date.now(),
  2,
);
printStats(stats);
