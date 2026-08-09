import type { EligibleChart } from "./models/Drawing";
import { getVocalModeLabel } from "./song-metadata.ts";

export function buildChartCsvData(charts: EligibleChart[]) {
  return [
    [
      "name",
      "diff",
      "lvl",
      "sanbaiLvl",
      "bpm",
      "artist",
      "sanbai_url",
      "song_id",
      "vocal_mode",
      "year",
      "language",
      "genre",
      "duration_seconds",
    ],
    ...charts.map((chart) => {
      return [
        chart.name,
        chart.diffAbbr,
        chart.level,
        chart.granularLevel,
        chart.bpm,
        chart.artist,
        chart.song.saHash?.length === 32
          ? `https://3icecream.com/ddr/song_details/${encodeURI(chart.song.saHash)}`
          : undefined,
        chart.sourceSongId,
        getVocalModeLabel(chart.song),
        chart.song.year,
        chart.song.language,
        chart.song.genre,
        chart.song.durationSeconds,
      ];
    }),
  ];
}
