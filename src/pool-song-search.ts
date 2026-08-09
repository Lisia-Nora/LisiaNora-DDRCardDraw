import type { Song } from "./models/SongData";
import { getVocalMode, type VocalMode } from "./song-metadata.ts";

const DUET_QUERY_TERMS = new Set([
  "duet",
  "duety",
  "duetow",
  "duetowy",
  "duetowa",
  "duetowe",
  "multi",
  "multiplayer",
]);
const SOLO_QUERY_TERMS = new Set(["solo", "solowy", "solowa", "solowe"]);
const POLISH_QUERY_TERMS = new Set(["polski", "polska", "polskie", "polsku"]);

export interface ParsedSongQuery {
  textQuery: string;
  vocalMode?: VocalMode;
  contradictoryVocalModes: boolean;
}

function normalizeSearchText(value: string | number | null | undefined) {
  return String(value ?? "")
    .normalize("NFKD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase()
    .trim();
}

function songSearchValue(song: Song) {
  const languageAliases =
    normalizeSearchText(song.language) === "polish"
      ? "polski polska polskie po polsku"
      : "";
  return [
    song.name,
    song.artist,
    song.creator,
    song.language,
    languageAliases,
    song.genre,
    song.year,
    song.id,
    song.search_hint,
    song.duet ? "duet duety duetow multi" : "solo solowe",
  ]
    .filter(Boolean)
    .map(normalizeSearchText)
    .join(" ");
}

export function parseSongQuery(query: string): ParsedSongQuery {
  const terms = normalizeSearchText(query).split(/\s+/).filter(Boolean);
  const wantsDuet = terms.some((term) => DUET_QUERY_TERMS.has(term));
  const wantsSolo = terms.some((term) => SOLO_QUERY_TERMS.has(term));
  const textQuery = terms
    .filter(
      (term) => !DUET_QUERY_TERMS.has(term) && !SOLO_QUERY_TERMS.has(term),
    )
    .filter((term) => term !== "po")
    .map((term) => (POLISH_QUERY_TERMS.has(term) ? "polish" : term))
    .join(" ");

  return {
    textQuery,
    vocalMode: wantsDuet ? "duet" : wantsSolo ? "solo" : undefined,
    contradictoryVocalModes: wantsDuet && wantsSolo,
  };
}

export function songMatchesVocalMode(song: Song, query: ParsedSongQuery) {
  if (query.contradictoryVocalModes) return false;
  return !query.vocalMode || getVocalMode(song) === query.vocalMode;
}

export function songMatchesPoolQuery(song: Song, query: string) {
  const parsed = parseSongQuery(query);
  if (!songMatchesVocalMode(song, parsed)) return false;

  const searchValue = songSearchValue(song);
  return parsed.textQuery
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => searchValue.includes(term));
}
