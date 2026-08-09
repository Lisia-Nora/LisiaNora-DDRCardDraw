import assert from "node:assert/strict";
import test from "node:test";

import type { Song } from "../src/models/SongData.ts";
import {
  parseSongQuery,
  songMatchesPoolQuery,
  songMatchesVocalMode,
} from "../src/pool-song-search.ts";

function song(overrides: Partial<Song> = {}): Song {
  return {
    id: "song-id",
    name: "Test Song",
    artist: "Test Artist",
    language: "Polish",
    genre: "Pop",
    bpm: "",
    charts: [],
    ...overrides,
  };
}

test("recognizes duet and multi terms from the pool editor", () => {
  const duet = song({ duet: true });
  for (const query of ["duet", "duety", "duetów", "multi"]) {
    assert.equal(songMatchesPoolQuery(duet, query), true, query);
  }
  assert.equal(songMatchesPoolQuery(song({ duet: false }), "duet"), false);
});

test("recognizes solo terms even when a title contains the word duet", () => {
  const solo = song({ name: "Cover [DUET]", duet: false });
  assert.equal(songMatchesPoolQuery(solo, "solo"), true);
  assert.equal(songMatchesPoolQuery(solo, "duet"), false);
});

test("combines vocal mode with other metadata terms", () => {
  const polishDuet = song({ duet: true, creator: "ChartAuthor" });
  assert.equal(songMatchesPoolQuery(polishDuet, "Polish duet"), true);
  assert.equal(songMatchesPoolQuery(polishDuet, "polskie duety"), true);
  assert.equal(songMatchesPoolQuery(polishDuet, "ChartAuthor multi"), true);
  assert.equal(songMatchesPoolQuery(polishDuet, "Anime duet"), false);
});

test("rejects contradictory solo and duet filters", () => {
  assert.equal(songMatchesPoolQuery(song({ duet: true }), "solo duet"), false);
});

test("separates pocket-picker text from its vocal-mode filter", () => {
  const parsed = parseSongQuery("Bring Me to Life duetów");
  assert.deepEqual(parsed, {
    textQuery: "bring me to life",
    vocalMode: "duet",
    contradictoryVocalModes: false,
  });
  assert.equal(songMatchesVocalMode(song({ duet: true }), parsed), true);
  assert.equal(songMatchesVocalMode(song({ duet: false }), parsed), false);
});
