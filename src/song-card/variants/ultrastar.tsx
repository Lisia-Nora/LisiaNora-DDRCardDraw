import { baseChartValues, type CardSectionProps } from "./base";
import styles from "../song-card.css";
import { getVocalModeLabel } from "../../song-metadata";

function formatDuration(seconds: number | undefined) {
  if (!seconds || seconds < 0) return "";
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.round(seconds % 60);
  return `${minutes}:${remainder.toString().padStart(2, "0")}`;
}

export function UltraStarCardCenter({ chart }: CardSectionProps) {
  const { name, artist, song } = baseChartValues(chart);
  return (
    <>
      <div className={styles.name}>{name}</div>
      <div className={styles.artist}>{artist}</div>
      {song && (
        <div className={styles.ultrastarMeta}>
          {[song.language, song.genre].filter(Boolean).join(" · ")}
        </div>
      )}
    </>
  );
}

export function UltraStarCardFooter({ chart }: CardSectionProps) {
  const { song } = baseChartValues(chart);
  return (
    <div className={`${styles.cardFooter} ${styles.ultrastarFooter}`}>
      <div>{song?.year || ""}</div>
      <div>{getVocalModeLabel(song) || ""}</div>
      <div>{formatDuration(song?.durationSeconds)}</div>
    </div>
  );
}
