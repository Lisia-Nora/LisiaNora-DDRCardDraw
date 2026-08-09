import { eligibleCharts } from "../card-draw";
import { useConfigState } from "../config-state";
import { useDrawState } from "../draw-state";
import { SongCard } from "../song-card";
import styles from "../drawing-list.css";
import { EligibleChart } from "../models/Drawing";
import {
  Navbar,
  NavbarGroup,
  NavbarDivider,
  Spinner,
  Button,
  ButtonGroup,
} from "@blueprintjs/core";
import { useIsNarrow } from "../hooks/useMediaQuery";
import { useAtom } from "jotai";
import { useCallback, useDeferredValue, useMemo, useState } from "react";
import { currentTabAtom, EligibleChartsListFilter } from "./filter";
import { DiffHistogram } from "./histogram";
import { isDegrs, TesterCard } from "../controls/degrs-tester";
import { Export } from "@blueprintjs/icons";
import { shareCharts } from "../utils/share";
import { DrawingProvider, stubDrawing } from "../drawing-context";
import { getPagination } from "./pagination";

function songKeyFromChart(chart: EligibleChart) {
  return chart.sourceSongId || `${chart.name}:${chart.artist}`;
}

export default function EligibleChartsList() {
  const gameData = useDrawState((s) => s.gameData);
  const [currentTab] = useDeferredValue(useAtom(currentTabAtom));
  const configState = useDeferredValue(useConfigState());
  const [requestedPage, setRequestedPage] = useState(0);
  const isNarrow = useIsNarrow();
  const isDisplayFiltered = currentTab !== "all";

  const charts = useMemo(
    () => (gameData ? Array.from(eligibleCharts(configState, gameData)) : []),
    [gameData, configState],
  );
  const [songs, filteredCharts] = useMemo(() => {
    const songs = new Set<string>();
    const filtered = charts.filter((chart) => {
      songs.add(songKeyFromChart(chart));
      if (isDisplayFiltered && chart.flags.every((f) => f !== currentTab)) {
        return false;
      }
      return true;
    });
    return [songs, filtered];
  }, [charts, isDisplayFiltered, currentTab]);

  const exportData = useCallback(async () => {
    await shareCharts(filteredCharts, "eligible");
  }, [filteredCharts]);

  const customStubDrawing = useMemo(
    () => ({ ...stubDrawing, cardVariant: gameData?.meta.cardVariant }),
    [gameData?.meta.cardVariant],
  );

  const { page, pageCount, start, end } = getPagination(
    filteredCharts.length,
    requestedPage,
  );
  const visibleCharts = filteredCharts.slice(start, end);

  if (!gameData) {
    return <Spinner />;
  }

  return (
    <>
      <Navbar
        style={{
          position: "sticky",
          top: "50px",
        }}
      >
        <NavbarGroup>
          {charts.length} eligible charts from {songs.size} songs (of{" "}
          {gameData.songs.length} total)
        </NavbarGroup>
        {configState.flags.size > 0 && !isNarrow && (
          <NavbarGroup>
            <NavbarDivider />
            <EligibleChartsListFilter />
          </NavbarGroup>
        )}
        <NavbarGroup align="right">
          {filteredCharts.length > 0 && (
            <>
              <span style={{ whiteSpace: "nowrap" }}>
                {start + 1}-{end} of {filteredCharts.length}
              </span>
              <ButtonGroup minimal>
                <Button
                  aria-label="Previous chart page"
                  title="Previous chart page"
                  icon="chevron-left"
                  disabled={page === 0}
                  onClick={() => setRequestedPage(page - 1)}
                />
                <Button
                  aria-label="Next chart page"
                  title="Next chart page"
                  icon="chevron-right"
                  disabled={page === pageCount - 1}
                  onClick={() => setRequestedPage(page + 1)}
                />
              </ButtonGroup>
              <NavbarDivider />
            </>
          )}
          <Button
            aria-label={isNarrow ? "Export Chart Data" : undefined}
            title="Export current chart data as a CSV file"
            icon={<Export />}
            onClick={exportData}
          >
            {isNarrow ? "" : "Export Chart Data"}
          </Button>
        </NavbarGroup>
      </Navbar>
      <DiffHistogram charts={filteredCharts} />
      <div className={styles.chartList}>
        <DrawingProvider
          key={gameData?.meta.cardVariant}
          initialDrawing={customStubDrawing}
        >
          {visibleCharts.map((chart, idx) =>
            isDegrs(chart) ? (
              <TesterCard
                chart={chart}
                key={`${songKeyFromChart(chart)}:${chart.diffAbbr}:${start + idx}`}
              />
            ) : (
              <SongCard
                chart={chart}
                key={`${songKeyFromChart(chart)}:${chart.diffAbbr}:${start + idx}`}
              />
            ),
          )}
        </DrawingProvider>
      </div>
    </>
  );
}
