import { nanoid } from "nanoid";
import type { StoreApi } from "zustand";
import { createWithEqualityFn } from "zustand/traditional";
import type {
  DrawProfile,
  ManualBucket,
  PersistedPoolStateV1,
} from "./models/DrawProfile";

const STORAGE_KEY = "ddr-tools-manual-pools-v1";

interface PoolState {
  profiles: DrawProfile[];
  activeProfileByDataSet: Record<string, string | undefined>;
  createProfile(this: void, dataSetName: string, name?: string): string;
  deleteProfile(this: void, profileId: string): void;
  renameProfile(this: void, profileId: string, name: string): void;
  setActiveProfile(
    this: void,
    dataSetName: string,
    profileId: string | undefined,
  ): void;
  togglePoolSong(this: void, profileId: string, songId: string): void;
  addBucket(this: void, profileId: string, name?: string): string;
  updateBucket(
    this: void,
    profileId: string,
    bucketId: string,
    patch: Partial<Pick<ManualBucket, "name" | "weight">>,
  ): void;
  deleteBucket(this: void, profileId: string, bucketId: string): void;
  toggleBucketSong(
    this: void,
    profileId: string,
    bucketId: string,
    songId: string,
  ): void;
  upsertProfile(this: void, profile: DrawProfile): void;
}

function loadPersistedState(): Pick<
  PoolState,
  "profiles" | "activeProfileByDataSet"
> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { profiles: [], activeProfileByDataSet: {} };
    const parsed = JSON.parse(raw) as PersistedPoolStateV1;
    if (parsed.version !== 1 || !Array.isArray(parsed.profiles)) {
      return { profiles: [], activeProfileByDataSet: {} };
    }
    return {
      profiles: parsed.profiles,
      activeProfileByDataSet: parsed.activeProfileByDataSet || {},
    };
  } catch (error) {
    console.warn("Failed to load saved song pools", error);
    return { profiles: [], activeProfileByDataSet: {} };
  }
}

function updateProfile(
  set: StoreApi<PoolState>["setState"],
  profileId: string,
  updater: (profile: DrawProfile) => DrawProfile,
) {
  set((state) => ({
    profiles: state.profiles.map((profile) =>
      profile.id === profileId
        ? { ...updater(profile), updatedAt: Date.now() }
        : profile,
    ),
  }));
}

export const usePoolState = createWithEqualityFn<PoolState>(
  (set, get) => ({
    ...loadPersistedState(),
    createProfile(dataSetName, name = "New profile") {
      const id = `pool-${nanoid(10)}`;
      const profile: DrawProfile = {
        id,
        name,
        dataSetName,
        poolSongIds: [],
        buckets: [],
        updatedAt: Date.now(),
      };
      set((state) => ({
        profiles: [...state.profiles, profile],
        activeProfileByDataSet: {
          ...state.activeProfileByDataSet,
          [dataSetName]: id,
        },
      }));
      return id;
    },
    deleteProfile(profileId) {
      const target = get().profiles.find((profile) => profile.id === profileId);
      set((state) => ({
        profiles: state.profiles.filter((profile) => profile.id !== profileId),
        activeProfileByDataSet: target
          ? { ...state.activeProfileByDataSet, [target.dataSetName]: undefined }
          : state.activeProfileByDataSet,
      }));
    },
    renameProfile(profileId, name) {
      updateProfile(set, profileId, (profile) => ({
        ...profile,
        name: name.trim() || profile.name,
      }));
    },
    setActiveProfile(dataSetName, profileId) {
      set((state) => ({
        activeProfileByDataSet: {
          ...state.activeProfileByDataSet,
          [dataSetName]: profileId,
        },
      }));
    },
    togglePoolSong(profileId, songId) {
      updateProfile(set, profileId, (profile) => {
        const songIds = new Set(profile.poolSongIds);
        if (songIds.has(songId)) songIds.delete(songId);
        else songIds.add(songId);
        return { ...profile, poolSongIds: Array.from(songIds) };
      });
    },
    addBucket(profileId, name) {
      const id = `bucket-${nanoid(8)}`;
      updateProfile(set, profileId, (profile) => ({
        ...profile,
        buckets: [
          ...profile.buckets,
          {
            id,
            name: name || `Bucket ${profile.buckets.length + 1}`,
            weight: 1,
            songIds: [],
          },
        ],
      }));
      return id;
    },
    updateBucket(profileId, bucketId, patch) {
      updateProfile(set, profileId, (profile) => ({
        ...profile,
        buckets: profile.buckets.map((bucket) =>
          bucket.id === bucketId
            ? {
                ...bucket,
                ...patch,
                name: patch.name?.trim() || bucket.name,
                weight:
                  patch.weight === undefined
                    ? bucket.weight
                    : Math.max(0, Math.floor(patch.weight)),
              }
            : bucket,
        ),
      }));
    },
    deleteBucket(profileId, bucketId) {
      updateProfile(set, profileId, (profile) => ({
        ...profile,
        buckets: profile.buckets.filter((bucket) => bucket.id !== bucketId),
      }));
    },
    toggleBucketSong(profileId, bucketId, songId) {
      updateProfile(set, profileId, (profile) => {
        const selectedBucket = profile.buckets.find(
          (bucket) => bucket.id === bucketId,
        );
        const removing = selectedBucket?.songIds.includes(songId);
        return {
          ...profile,
          // Membership is exclusive inside one profile. This keeps exact bucket
          // distributions possible and avoids drawing the same song twice.
          buckets: profile.buckets.map((bucket) => ({
            ...bucket,
            songIds:
              bucket.id === bucketId && !removing
                ? Array.from(new Set([...bucket.songIds, songId]))
                : bucket.songIds.filter((id) => id !== songId),
          })),
        };
      });
    },
    upsertProfile(profile) {
      set((state) => ({
        profiles: state.profiles.some((item) => item.id === profile.id)
          ? state.profiles.map((item) =>
              item.id === profile.id ? profile : item,
            )
          : [...state.profiles, profile],
        activeProfileByDataSet: {
          ...state.activeProfileByDataSet,
          [profile.dataSetName]: profile.id,
        },
      }));
    },
  }),
  Object.is,
);

usePoolState.subscribe((state) => {
  try {
    const persisted: PersistedPoolStateV1 = {
      version: 1,
      profiles: state.profiles,
      activeProfileByDataSet: state.activeProfileByDataSet,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
  } catch (error) {
    console.warn("Failed to save song pools", error);
  }
});

export function getActiveProfile(dataSetName: string) {
  const state = usePoolState.getState();
  const profileId = state.activeProfileByDataSet[dataSetName];
  return state.profiles.find((profile) => profile.id === profileId);
}
