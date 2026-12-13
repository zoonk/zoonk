import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { type StatsAnalysisViewAt, getStatsAnalysisView } from "../_utils/stats-analysis";
import { type StatsAnalysisPath } from "../_utils/stats-analysis-groups";
import { type StatsPeriod, buildStatsPeriodQuery, getStatsPeriod } from "../_utils/stats-period";
import { StatsExplorerLayout } from "./stats-explorer-layout";

type StatsSearchParams = Record<string, string | string[] | undefined>;

type StatsExplorerContext<Path extends StatsAnalysisPath> = {
  params: StatsSearchParams;
  periodQuery: string;
  selectedView: StatsAnalysisViewAt<Path>;
  statsPeriod: StatsPeriod;
};

export async function StatsExplorerRoute<Path extends StatsAnalysisPath>({
  children,
  path,
  searchParams,
}: {
  children: (context: StatsExplorerContext<Path>) => React.ReactNode;
  path: Path;
  searchParams: Promise<StatsSearchParams>;
}) {
  const [params, timeZone] = await Promise.all([searchParams, getAdminTimeZone()]);
  // Only the period's own fields, so the cached read is keyed on them and not the whole URL.
  const statsPeriod = await getStatsPeriod({
    end: params.end,
    offset: params.offset,
    period: params.period,
    start: params.start,
    timeZone,
  });

  const selectedView = getStatsAnalysisView({ path, value: params.view });
  const periodQuery = buildStatsPeriodQuery(statsPeriod);

  return (
    <StatsExplorerLayout
      periodQuery={periodQuery}
      selectedView={selectedView}
      statsPeriod={statsPeriod}
    >
      {children({ params, periodQuery, selectedView, statsPeriod })}
    </StatsExplorerLayout>
  );
}
