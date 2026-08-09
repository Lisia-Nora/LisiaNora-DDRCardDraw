import type { Drawing, EligibleChart } from "./models/Drawing";

export function getDisplayedCharts(drawing: Drawing): EligibleChart[] {
  const pocketPicks = new Map(
    drawing.pocketPicks.map((pick) => [pick.chartId, pick.pick]),
  );

  return drawing.charts.flatMap((chart) => {
    const pocketPick = pocketPicks.get(chart.id);
    if (pocketPick) return [pocketPick];
    return chart.type === "DRAWN" ? [chart] : [];
  });
}
