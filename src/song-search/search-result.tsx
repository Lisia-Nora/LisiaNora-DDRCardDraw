import { JSX } from "react";
import { AbbrDifficulty } from "../game-data-utils";
import { useIntl } from "../hooks/useIntl";
import { Song, Chart } from "../models/SongData";
import { SongJacket } from "../song-jacket";
import styles from "./song-search.css";
import { MenuItem } from "@blueprintjs/core";
import { formatSongMetadata } from "../song-metadata";

export interface SearchResultData {
  song: Song;
  chart: Chart | "none";
}

interface ResultsProps {
  data: SearchResultData;
  selected: boolean;
  handleClick: React.MouseEventHandler<HTMLElement>;
  drawUnit?: "chart" | "song";
}

export function SearchResult({
  data,
  selected,
  handleClick,
  drawUnit,
}: ResultsProps) {
  const song = data.song;
  const { t } = useIntl();
  const detailedSongResult =
    drawUnit === "song" && typeof data.chart === "object";
  let label: string | JSX.Element;
  let disabled = false;
  if (typeof data.chart === "object" && drawUnit !== "song") {
    label = (
      <>
        <AbbrDifficulty diffClass={data.chart.diffClass} /> {data.chart.lvl}
      </>
    );
  } else if (typeof data.chart === "string") {
    label = t("noMatchingCharts");
    disabled = true;
  } else {
    label = song.artist_translation || song.artist;
  }

  const text = detailedSongResult ? (
    <div className={styles.searchResultRow}>
      <span className={styles.searchResultImage}>
        <SongJacket
          song={song}
          height={42}
          className={styles.searchResultJacket}
        />
      </span>
      <div className={styles.searchResultText}>
        <div className={styles.searchResultTitle}>
          {song.name_translation || song.name}
        </div>
        <div className={styles.searchResultArtist}>
          {song.artist_translation || song.artist}
        </div>
        <div className={styles.searchResultMeta}>
          {formatSongMetadata(song)}
        </div>
      </div>
    </div>
  ) : (
    song.name_translation || song.name
  );

  return (
    <MenuItem
      selected={selected}
      disabled={disabled}
      icon={
        detailedSongResult ? undefined : (
          <SongJacket song={song} height={26} className={styles.img} />
        )
      }
      multiline={detailedSongResult}
      text={text}
      label={detailedSongResult ? undefined : (label as string)}
      onClick={handleClick}
    />
  );
}
