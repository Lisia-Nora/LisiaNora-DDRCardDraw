import {
  Button,
  Card,
  Checkbox,
  FormGroup,
  HTMLSelect,
  InputGroup,
  NumericInput,
} from "@blueprintjs/core";
import { Add, FloppyDisk, Trash } from "@blueprintjs/icons";
import { useMemo, useState } from "react";
import { shallow } from "zustand/shallow";
import { useConfigState } from "../config-state";
import { useDrawState } from "../draw-state";
import { exactBucketCounts } from "../manual-draw";
import { songMatchesPoolQuery } from "../pool-song-search";
import { usePoolState } from "../pool-state";
import { formatSongMetadata } from "../song-metadata";
import styles from "./pool-controls.css";

const MAX_RESULTS = 100;

export function PoolControls() {
  const [dataSetName, gameData] = useDrawState(
    (state) => [state.dataSetName, state.gameData],
    shallow,
  );
  const [drawMode, forceDistribution, chartCount, updateConfig] =
    useConfigState(
      (state) => [
        state.drawMode,
        state.forceDistribution,
        state.chartCount,
        state.update,
      ],
      shallow,
    );
  const poolState = usePoolState();
  const profiles = poolState.profiles.filter(
    (profile) => profile.dataSetName === dataSetName,
  );
  const activeProfileId = poolState.activeProfileByDataSet[dataSetName];
  const activeProfile = profiles.find(
    (profile) => profile.id === activeProfileId,
  );
  const [selectedBucketId, setSelectedBucketId] = useState<string>();
  const [query, setQuery] = useState("");

  const effectiveBucketId = activeProfile?.buckets.some(
    (bucket) => bucket.id === selectedBucketId,
  )
    ? selectedBucketId
    : activeProfile?.buckets[0]?.id;

  const matchingSongs = useMemo(() => {
    if (!gameData) return [];
    return gameData.songs.filter((song) => songMatchesPoolQuery(song, query));
  }, [gameData, query]);
  const visibleSongs = matchingSongs.slice(0, MAX_RESULTS);
  const catalogIds = useMemo(
    () =>
      new Set(
        (gameData?.songs || []).flatMap((song) => (song.id ? [song.id] : [])),
      ),
    [gameData],
  );
  const flatMembership = new Set(activeProfile?.poolSongIds || []);
  const bucketBySong = (() => {
    const result = new Map<string, string>();
    for (const bucket of activeProfile?.buckets || []) {
      for (const songId of bucket.songIds) result.set(songId, bucket.id);
    }
    return result;
  })();
  const selectedBucket = activeProfile?.buckets.find(
    (bucket) => bucket.id === effectiveBucketId,
  );
  const exactCounts = activeProfile
    ? exactBucketCounts(
        activeProfile.buckets.map((bucket) => bucket.weight),
        chartCount,
      )
    : [];
  const missingPoolSongs = activeProfile
    ? activeProfile.poolSongIds.filter((songId) => !catalogIds.has(songId))
        .length
    : 0;

  if (!gameData?.meta.supportsManualPools) return null;

  function createProfile() {
    poolState.createProfile(dataSetName, `Profile ${profiles.length + 1}`);
  }

  return (
    <section className={styles.root}>
      <FormGroup label="Draw mode">
        <HTMLSelect
          fill
          value={drawMode}
          onChange={(event) =>
            updateConfig({
              drawMode: event.currentTarget.value as typeof drawMode,
            })
          }
        >
          <option value="standard">Standard — entire catalog</option>
          <option value="savedPool">Saved pool</option>
          <option value="manualBuckets">Manual weighted buckets</option>
        </HTMLSelect>
      </FormGroup>

      {drawMode !== "standard" && (
        <>
          <div className={styles.toolbar}>
            <FormGroup label="Saved profile">
              <HTMLSelect
                fill
                value={activeProfileId || ""}
                onChange={(event) =>
                  poolState.setActiveProfile(
                    dataSetName,
                    event.currentTarget.value || undefined,
                  )
                }
              >
                <option value="">Select a profile…</option>
                {profiles.map((profile) => (
                  <option key={profile.id} value={profile.id}>
                    {profile.name}
                  </option>
                ))}
              </HTMLSelect>
            </FormGroup>
            <Button icon={<Add />} onClick={createProfile}>
              New profile
            </Button>
          </div>

          {activeProfile && (
            <>
              <div className={styles.toolbar}>
                <InputGroup
                  key={activeProfile.id}
                  defaultValue={activeProfile.name}
                  aria-label="Profile name"
                  leftIcon={<FloppyDisk />}
                  onBlur={(event) =>
                    poolState.renameProfile(
                      activeProfile.id,
                      event.currentTarget.value,
                    )
                  }
                />
                <Button
                  intent="danger"
                  icon={<Trash />}
                  onClick={() => {
                    if (
                      window.confirm(`Delete profile “${activeProfile.name}”?`)
                    ) {
                      poolState.deleteProfile(activeProfile.id);
                    }
                  }}
                >
                  Delete profile
                </Button>
              </div>

              {drawMode === "manualBuckets" && (
                <>
                  <Checkbox
                    checked={forceDistribution}
                    label="Force expected distribution"
                    onChange={(event) =>
                      updateConfig({
                        forceDistribution: event.currentTarget.checked,
                      })
                    }
                  />
                  <div className={styles.bucketList}>
                    {activeProfile.buckets.map((bucket, index) => (
                      <Card
                        compact
                        interactive
                        key={bucket.id}
                        className={`${styles.bucket} ${
                          effectiveBucketId === bucket.id
                            ? styles.bucketActive
                            : ""
                        }`}
                        onClick={() => setSelectedBucketId(bucket.id)}
                      >
                        <InputGroup
                          key={bucket.id}
                          defaultValue={bucket.name}
                          aria-label="Bucket name"
                          onClick={(event) => event.stopPropagation()}
                          onBlur={(event) =>
                            poolState.updateBucket(
                              activeProfile.id,
                              bucket.id,
                              { name: event.currentTarget.value },
                            )
                          }
                        />
                        <NumericInput
                          min={0}
                          value={bucket.weight}
                          aria-label="Bucket weight"
                          onClick={(event) => event.stopPropagation()}
                          onValueChange={(weight) =>
                            poolState.updateBucket(
                              activeProfile.id,
                              bucket.id,
                              { weight },
                            )
                          }
                        />
                        <span className={styles.summary}>
                          {bucket.songIds.length} songs
                          {bucket.songIds.some(
                            (songId) => !catalogIds.has(songId),
                          )
                            ? ` · ${bucket.songIds.filter((songId) => !catalogIds.has(songId)).length} missing`
                            : ""}
                          {forceDistribution
                            ? ` · ${exactCounts[index]} draws`
                            : ""}
                        </span>
                        <Button
                          minimal
                          intent="danger"
                          icon={<Trash />}
                          aria-label={`Delete ${bucket.name}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            poolState.deleteBucket(activeProfile.id, bucket.id);
                          }}
                        />
                      </Card>
                    ))}
                  </div>
                  <Button
                    icon={<Add />}
                    onClick={() => {
                      const id = poolState.addBucket(activeProfile.id);
                      setSelectedBucketId(id);
                    }}
                  >
                    Add bucket
                  </Button>
                </>
              )}

              <FormGroup
                label={
                  drawMode === "savedPool"
                    ? `Pool songs (${activeProfile.poolSongIds.length}${
                        missingPoolSongs ? `, ${missingPoolSongs} missing` : ""
                      })`
                    : `Songs in ${selectedBucket?.name || "selected bucket"}`
                }
                helperText={`${matchingSongs.length} matches; showing up to ${MAX_RESULTS}`}
              >
                <InputGroup
                  type="search"
                  leftIcon="search"
                  value={query}
                  placeholder="Search title, artist, language, solo/duet/multi…"
                  onValueChange={setQuery}
                />
              </FormGroup>
              <div className={styles.results}>
                {visibleSongs.map((song) => {
                  if (!song.id) return null;
                  const assignedBucketId = bucketBySong.get(song.id);
                  const assignedBucket = activeProfile.buckets.find(
                    (bucket) => bucket.id === assignedBucketId,
                  );
                  const checked =
                    drawMode === "savedPool"
                      ? flatMembership.has(song.id)
                      : assignedBucketId === effectiveBucketId;
                  return (
                    <label className={styles.song} key={song.id}>
                      <Checkbox
                        checked={checked}
                        disabled={
                          drawMode === "manualBuckets" && !effectiveBucketId
                        }
                        onChange={() => {
                          if (drawMode === "savedPool") {
                            poolState.togglePoolSong(
                              activeProfile.id,
                              song.id!,
                            );
                          } else if (effectiveBucketId) {
                            poolState.toggleBucketSong(
                              activeProfile.id,
                              effectiveBucketId,
                              song.id!,
                            );
                          }
                        }}
                      />
                      {song.jacket ? (
                        <img
                          className={styles.cover}
                          src={`jackets/${song.jacket}`}
                          loading="lazy"
                        />
                      ) : (
                        <span className={styles.cover} />
                      )}
                      <span className={styles.songText}>
                        <div className={styles.songTitle}>{song.name}</div>
                        <div className={styles.songArtist}>{song.artist}</div>
                        <div className={styles.songMeta}>
                          {formatSongMetadata(song)}
                        </div>
                      </span>
                      <span className={styles.summary}>
                        {assignedBucket?.name || ""}
                      </span>
                    </label>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
