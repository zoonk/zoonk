import { Suspense } from "react";
import { type StatsAnalysisViewAt } from "../_utils/stats-analysis";
import { type StatsAnalysisPath } from "../_utils/stats-analysis-groups";
import { type StatsPeriod } from "../_utils/stats-period";
import { StatsExplorerPageSkeleton, StatsExplorerSkeleton } from "./stats-explorer-layout";
import { StatsExplorerRoute } from "./stats-explorer-route";

export function StatsMetricsPage<Path extends StatsAnalysisPath>({
  metrics: Metrics,
  path,
  searchParams,
}: {
  metrics: React.ComponentType<{ statsPeriod: StatsPeriod; view: StatsAnalysisViewAt<Path> }>;
  path: Path;
  searchParams: React.ComponentProps<typeof StatsExplorerRoute>["searchParams"];
}) {
  return (
    <Suspense fallback={<StatsExplorerPageSkeleton />}>
      <StatsExplorerRoute path={path} searchParams={searchParams}>
        {({ periodQuery, selectedView, statsPeriod }) => (
          <Suspense fallback={<StatsExplorerSkeleton />} key={`${selectedView.id}-${periodQuery}`}>
            <Metrics statsPeriod={statsPeriod} view={selectedView} />
          </Suspense>
        )}
      </StatsExplorerRoute>
    </Suspense>
  );
}
