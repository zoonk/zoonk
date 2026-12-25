export const PROGRESS_CHART_HEIGHT = 220;

/** As Recharts renders it on the server, an empty box at the chart's size, so nothing moves when it draws. */
export function ProgressChartPlaceholder() {
  return <div className="relative w-full" style={{ height: PROGRESS_CHART_HEIGHT }} />;
}
