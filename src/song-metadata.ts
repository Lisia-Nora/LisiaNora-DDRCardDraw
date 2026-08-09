import type { Song } from "./models/SongData";

export type VocalMode = "solo" | "duet";

export function getVocalMode(
  song: Pick<Song, "duet"> | undefined,
): VocalMode | undefined {
  if (song?.duet === true) return "duet";
  if (song?.duet === false) return "solo";
  return undefined;
}

export function getVocalModeLabel(song: Pick<Song, "duet"> | undefined) {
  return getVocalMode(song)?.toUpperCase();
}

export function formatSongMetadata(
  song: Pick<Song, "duet" | "year" | "language">,
) {
  return [getVocalModeLabel(song), song.year, song.language]
    .filter((value) => value !== undefined && value !== "")
    .join(" · ");
}
