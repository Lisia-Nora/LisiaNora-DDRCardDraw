import assert from "node:assert/strict";
import test from "node:test";
import {
  drawFromManualProfile,
  exactBucketCounts,
} from "../src/manual-draw.ts";
import type { EligibleChart } from "../src/models/Drawing.ts";
import type { DrawProfile } from "../src/models/DrawProfile.ts";

function candidate(songId: string): EligibleChart {
  return { sourceSongId: songId } as EligibleChart;
}

const profile: DrawProfile = {
  id: "profile",
  name: "Test",
  dataSetName: "ultrastar",
  poolSongIds: ["a", "b", "c"],
  buckets: [
    { id: "polish", name: "Polish", weight: 2, songIds: ["a", "b"] },
    { id: "duets", name: "Duets", weight: 1, songIds: ["c"] },
    { id: "anime", name: "Anime", weight: 2, songIds: ["d", "e"] },
  ],
  updatedAt: 0,
};

test("turns 2/1/2 weights into exact quotas for five songs", () => {
  assert.deepEqual(exactBucketCounts([2, 1, 2], 5), [2, 1, 2]);
});

test("draws a saved pool without replacement", () => {
  const result = drawFromManualProfile(
    [candidate("a"), candidate("b"), candidate("c")],
    profile,
    "savedPool",
    3,
    false,
    { random: () => 0 },
  );
  assert.deepEqual(
    result.map((item) => item.chart.sourceSongId),
    ["a", "b", "c"],
  );
});

test("enforces exact manual bucket distribution", () => {
  const result = drawFromManualProfile(
    ["a", "b", "c", "d", "e"].map(candidate),
    profile,
    "manualBuckets",
    5,
    true,
    { random: () => 0 },
  );
  assert.deepEqual(
    result.map((item) => item.bucketId),
    ["polish", "polish", "duets", "anime", "anime"],
  );
  assert.equal(new Set(result.map((item) => item.chart.sourceSongId)).size, 5);
});

test("redraw can be constrained to the original bucket", () => {
  const result = drawFromManualProfile(
    ["a", "b", "c", "d", "e"].map(candidate),
    profile,
    "manualBuckets",
    1,
    true,
    {
      requiredBucketId: "anime",
      excludeSongIds: new Set(["d"]),
      random: () => 0,
    },
  );
  assert.equal(result[0].bucketId, "anime");
  assert.equal(result[0].chart.sourceSongId, "e");
});
