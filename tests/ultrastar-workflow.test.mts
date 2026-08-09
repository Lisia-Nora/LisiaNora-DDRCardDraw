import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { buildChartCsvData } from "../src/chart-csv.ts";
import { getDisplayedCharts } from "../src/displayed-charts.ts";
import type {
  Drawing,
  DrawnChart,
  EligibleChart,
} from "../src/models/Drawing.ts";
import type { GameData, Song } from "../src/models/SongData.ts";
import { formatSongMetadata, getVocalModeLabel } from "../src/song-metadata.ts";

function chart(id: string, song: Song): DrawnChart {
  return {
    id,
    type: "DRAWN",
    sourceSongId: song.id,
    name: song.name,
    artist: song.artist,
    jacket: song.jacket || "",
    bpm: song.bpm,
    diffAbbr: "song",
    diffColor: "#000",
    level: 1,
    flags: [],
    extras: [],
    song,
  };
}

function song(id: string, duet: boolean): Song {
  return {
    id,
    name: `Song ${id}`,
    artist: "Artist",
    bpm: "",
    duet,
    year: 2003,
    language: "English",
    genre: "Rock",
    durationSeconds: 249.6,
    charts: [],
  };
}

test("formats vocal metadata without treating missing data as solo", () => {
  assert.equal(
    formatSongMetadata(song("solo", false)),
    "SOLO · 2003 · English",
  );
  assert.equal(formatSongMetadata(song("duet", true)), "DUET · 2003 · English");
  assert.equal(getVocalModeLabel(undefined), undefined);
});

test("exports pocket picks, including picks that replace placeholders", () => {
  const original = chart("original", song("original", false));
  const replacement = chart("replacement", song("replacement", true));
  const playerPick = chart("player-pick", song("player-pick", false));
  const drawing: Drawing = {
    id: "drawing",
    cardVariant: "ultrastar",
    players: [],
    charts: [original, { id: "placeholder", type: "PLACEHOLDER" }],
    bans: [],
    protects: [],
    winners: [],
    pocketPicks: [
      {
        player: 1,
        chartId: original.id,
        pick: replacement,
        targetType: "DRAWN",
      },
      {
        player: 2,
        chartId: "placeholder",
        pick: playerPick,
        targetType: "PLACEHOLDER",
      },
    ],
  };

  assert.deepEqual(
    getDisplayedCharts(drawing).map((item) => item.sourceSongId),
    ["replacement", "player-pick"],
  );
});

test("adds UltraStar metadata to chart CSV data", () => {
  const duetChart: EligibleChart = chart("duet", song("duet", true));
  const csv = buildChartCsvData([duetChart]);
  const header = csv[0];
  const row = csv[1];

  assert.equal(row[header.indexOf("song_id")], "duet");
  assert.equal(row[header.indexOf("vocal_mode")], "DUET");
  assert.equal(row[header.indexOf("year")], 2003);
  assert.equal(row[header.indexOf("language")], "English");
  assert.equal(row[header.indexOf("duration_seconds")], 249.6);
});

test("generated UltraStar data has explicit modes, unique IDs, and one chart per song", async () => {
  const data = JSON.parse(
    await readFile(
      new URL("../src/songs/ultrastar.json", import.meta.url),
      "utf8",
    ),
  ) as GameData;
  const ids = data.songs.map((item) => item.id);

  assert.equal(new Set(ids).size, data.songs.length);
  assert.equal(
    data.songs.every((item) => typeof item.duet === "boolean"),
    true,
  );
  assert.equal(
    data.songs.every(
      (item) => item.charts.length === 1 && item.charts[0].style === "karaoke",
    ),
    true,
  );

  const bringMeToLife = data.songs.filter(
    (item) => item.name === "Bring Me to Life" && item.artist === "Evanescence",
  );
  assert.deepEqual(
    bringMeToLife
      .map((item) => item.duet)
      .sort((left, right) => (left === right ? 0 : left ? 1 : -1)),
    [false, true],
  );
});
