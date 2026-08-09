import { copyFile, mkdir, readdir, stat, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import type { GameData, Song } from "../src/models/SongData.ts";
import {
  deduplicateUltraStarRows,
  parseUltraStarExport,
  type UltraStarExportRow,
} from "./ultrastar/parse.mts";
import { writeJsonData } from "./utils.mts";

const args = process.argv.slice(2);
const sourceArg = args.shift();
const stubArg = args[0]?.startsWith("--")
  ? "ultrastar"
  : args.shift() || "ultrastar";
const options = args;
if (!sourceArg) {
  console.error(
    "Usage: npm run import:ultrastar -- path/to/export [dataset-name] [--prune]",
  );
  process.exit(1);
}

const sourceDir = resolve(sourceArg);
const csvPath = join(sourceDir, "result.csv");
const thumbnailDir = join(sourceDir, "Miniatury");
const stub = stubArg.replace(/[^a-zA-Z0-9_-]/g, "-");
const outputDataPath = resolve(`src/songs/${stub}.json`);
const outputImageDir = resolve(`src/assets/jackets/ultrastar/${stub}`);
const reportPath = join(sourceDir, `${stub}-import-report.json`);
const prune = options.includes("--prune");

if (!existsSync(csvPath) || !existsSync(thumbnailDir)) {
  throw new Error(
    `Expected result.csv and Miniatury in the source directory: ${sourceDir}`,
  );
}

const sourceCsv = await import("node:fs/promises").then((fs) =>
  fs.readFile(csvPath, "utf8"),
);
const parsed = parseUltraStarExport(sourceCsv);
if (parsed.invalidHeaders.length || parsed.parseErrors.length) {
  throw new Error(
    `Invalid UltraStar export. Missing headers: ${parsed.invalidHeaders.join(", ")}. ` +
      `CSV errors: ${JSON.stringify(parsed.parseErrors.slice(0, 5))}`,
  );
}

const { rows, duplicates, duplicateSongs } = deduplicateUltraStarRows(
  parsed.rows,
);
const thumbnailNames = (await readdir(thumbnailDir)).filter((file) =>
  /\.jpg$/i.test(file),
);
const thumbnails = new Map(
  thumbnailNames.map((file) => [
    basename(file, extname(file)).toUpperCase(),
    file,
  ]),
);
const csvHashes = new Set(rows.map((row) => row.Hash));
const missingThumbnails: string[] = [];
const invalidHashes: UltraStarExportRow[] = [];
const incompleteRows: UltraStarExportRow[] = [];
const damagedTextRows: string[] = [];

function rowToSong(row: UltraStarExportRow): Song | null {
  if (!/^[0-9A-F]{32}$/.test(row.Hash)) {
    invalidHashes.push(row);
    return null;
  }
  if (!row.Title || !row.Artist) incompleteRows.push(row);
  if (Object.values(row).some((value) => value.includes("\uFFFD"))) {
    damagedTextRows.push(row.Hash);
  }
  const thumbnail = thumbnails.get(row.Hash);
  if (!thumbnail) missingThumbnails.push(row.Hash);
  const duration = Number(row.Duration);
  const year = /^\d{4}$/.test(row.Year) ? Number(row.Year) : undefined;
  return {
    id: row.Hash,
    name: row.Title || `Unknown song ${row.Hash.slice(0, 8)}`,
    artist: row.Artist || "Unknown artist",
    creator: row.CreatorName || undefined,
    year,
    language: row.Language || undefined,
    genre: row.Genre || undefined,
    durationSeconds: Number.isFinite(duration) && duration >= 0 ? duration : 0,
    duet: row.Duet.toLowerCase() === "true",
    search_hint: [
      row.Duet.toLowerCase() === "true" ? "duet multi" : "solo",
      row.CreatorName,
      row.Language,
      row.Genre,
      row.Year,
      row.Hash,
    ]
      .filter(Boolean)
      .join(" "),
    bpm: "",
    jacket: thumbnail ? `ultrastar/${stub}/${row.Hash}.jpg` : "",
    charts: [{ style: "karaoke", diffClass: "song", lvl: 1 }],
  };
}

const songs = rows
  .map(rowToSong)
  .filter((song): song is Song => song !== null)
  .sort((left, right) =>
    `${left.name}\u0000${left.artist}\u0000${left.id}`.localeCompare(
      `${right.name}\u0000${right.artist}\u0000${right.id}`,
    ),
  );

const csvStat = await stat(csvPath);
const data: GameData = {
  meta: {
    lastUpdated: Math.floor(csvStat.mtimeMs),
    styles: ["karaoke"],
    difficulties: [{ key: "song", color: "#8a5cf5" }],
    flags: [],
    drawUnit: "song",
    supportsManualPools: true,
    cardVariant: "ultrastar",
  },
  defaults: {
    style: "karaoke",
    difficulties: ["song"],
    flags: [],
    lowerLvlBound: 1,
    upperLvlBound: 1,
  },
  i18n: {
    en: {
      name: "UltraStar Deluxe",
      karaoke: "Karaoke",
      song: "Song",
      $abbr: { song: "Song" },
    },
  },
  songs,
};

await mkdir(outputImageDir, { recursive: true });
const copyJobs = rows.flatMap((row) => {
  const thumbnail = thumbnails.get(row.Hash);
  return thumbnail ? [[thumbnail, `${row.Hash}.jpg`] as const] : [];
});
for (let index = 0; index < copyJobs.length; index += 64) {
  await Promise.all(
    copyJobs
      .slice(index, index + 64)
      .map(([from, to]) =>
        copyFile(join(thumbnailDir, from), join(outputImageDir, to)),
      ),
  );
}

const removedImages: string[] = [];
if (prune) {
  const { rm } = await import("node:fs/promises");
  for (const file of await readdir(outputImageDir)) {
    const hash = basename(file, extname(file)).toUpperCase();
    if (/\.jpg$/i.test(file) && !csvHashes.has(hash)) {
      await rm(join(outputImageDir, file));
      removedImages.push(file);
    }
  }
}

await writeJsonData(data, outputDataPath, Math.floor(csvStat.mtimeMs), 2);
const orphanThumbnails = Array.from(thumbnails.keys()).filter(
  (hash) => !csvHashes.has(hash),
);
const report = {
  source: csvPath,
  generatedAt: new Date().toISOString(),
  inputRows: parsed.rows.length,
  importedSongs: songs.length,
  duplicateHashGroups: duplicates,
  duplicateSongGroups: duplicateSongs,
  invalidHashes,
  incompleteRows,
  damagedTextRows,
  missingThumbnails,
  orphanThumbnails,
  removedImages,
};
await writeFile(reportPath, JSON.stringify(report, null, 2) + "\n", "utf8");

console.log(`Imported ${songs.length} UltraStar songs into ${outputDataPath}`);
console.log(`Copied ${copyJobs.length} thumbnails into ${outputImageDir}`);
console.log(`Import report written to ${reportPath}`);
