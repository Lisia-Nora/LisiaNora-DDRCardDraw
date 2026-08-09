import type { EligibleChart } from "./models/Drawing";
import type { DrawMode, DrawProfile } from "./models/DrawProfile";

export interface ManualDrawSelection {
  chart: EligibleChart;
  bucketId?: string;
}

export interface ManualDrawOptions {
  excludeSongIds?: ReadonlySet<string>;
  requiredBucketId?: string;
  random?: () => number;
}

function pickOne<T>(items: T[], random: () => number): T | undefined {
  if (!items.length) return undefined;
  return items[Math.floor(random() * items.length)];
}

function availableBySongId(
  candidates: EligibleChart[],
  excluded: ReadonlySet<string>,
) {
  const bySongId = new Map<string, EligibleChart[]>();
  for (const chart of candidates) {
    const songId = chart.sourceSongId;
    if (!songId || excluded.has(songId)) continue;
    const current = bySongId.get(songId) || [];
    current.push(chart);
    bySongId.set(songId, current);
  }
  return bySongId;
}

function exactBucketCounts(weights: number[], total: number): number[] {
  const weightTotal = weights.reduce((sum, weight) => sum + weight, 0);
  if (!weightTotal || total <= 0) return weights.map(() => 0);
  const raw = weights.map((weight) => (weight / weightTotal) * total);
  const result = raw.map(Math.floor);
  let remaining = total - result.reduce((sum, count) => sum + count, 0);
  const order = raw
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((left, right) =>
      right.fraction === left.fraction
        ? left.index - right.index
        : right.fraction - left.fraction,
    );
  for (let index = 0; remaining > 0; index++, remaining--) {
    result[order[index % order.length].index] += 1;
  }
  return result;
}

export function drawFromManualProfile(
  candidates: EligibleChart[],
  profile: DrawProfile | undefined,
  mode: DrawMode,
  count: number,
  forceDistribution: boolean,
  options: ManualDrawOptions = {},
): ManualDrawSelection[] {
  if (!profile || mode === "standard" || count <= 0) return [];
  const random = options.random || Math.random;
  const used = new Set(options.excludeSongIds || []);
  const bySongId = availableBySongId(candidates, used);
  const result: ManualDrawSelection[] = [];

  function selectFromIds(songIds: string[], bucketId?: string) {
    const availableIds = songIds.filter(
      (songId) => bySongId.has(songId) && !used.has(songId),
    );
    const songId = pickOne(availableIds, random);
    if (!songId) return false;
    const chart = pickOne(bySongId.get(songId) || [], random);
    if (!chart) return false;
    used.add(songId);
    result.push({ chart, bucketId });
    return true;
  }

  if (mode === "savedPool") {
    while (result.length < count && selectFromIds(profile.poolSongIds)) {
      // draw without replacement until the requested count is met
    }
    return result;
  }

  const buckets = profile.buckets.filter(
    (bucket) =>
      bucket.weight > 0 &&
      (!options.requiredBucketId || bucket.id === options.requiredBucketId),
  );
  if (!buckets.length) return result;

  if (forceDistribution) {
    const quotas = exactBucketCounts(
      buckets.map((bucket) => bucket.weight),
      count,
    );
    for (let bucketIndex = 0; bucketIndex < buckets.length; bucketIndex++) {
      for (let drawn = 0; drawn < quotas[bucketIndex]; drawn++) {
        if (
          !selectFromIds(buckets[bucketIndex].songIds, buckets[bucketIndex].id)
        ) {
          return result;
        }
      }
    }
    return result;
  }

  while (result.length < count) {
    const weightedBuckets = buckets.flatMap((bucket) =>
      bucket.songIds.some((songId) => bySongId.has(songId) && !used.has(songId))
        ? Array.from({ length: bucket.weight }, () => bucket)
        : [],
    );
    const bucket = pickOne(weightedBuckets, random);
    if (!bucket || !selectFromIds(bucket.songIds, bucket.id)) break;
  }
  return result;
}

export { exactBucketCounts };
