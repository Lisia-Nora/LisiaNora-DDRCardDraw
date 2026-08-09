export type DrawMode = "standard" | "savedPool" | "manualBuckets";

export interface ManualBucket {
  id: string;
  name: string;
  weight: number;
  songIds: string[];
}

export interface DrawProfile {
  id: string;
  name: string;
  dataSetName: string;
  poolSongIds: string[];
  buckets: ManualBucket[];
  updatedAt: number;
}

export interface PersistedPoolStateV1 {
  version: 1;
  profiles: DrawProfile[];
  activeProfileByDataSet: Record<string, string | undefined>;
}
