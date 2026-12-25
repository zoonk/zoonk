import { STATS_ANALYSIS_GROUPS, type StatsAnalysisPath } from "./stats-analysis-groups";

export type StatsAnalysisView = (typeof STATS_ANALYSIS_GROUPS)[number]["views"][number];

export type StatsAnalysisViewAt<Path extends StatsAnalysisPath> = Extract<
  StatsAnalysisView,
  { path: Path }
>;

export type ContentAnalysisView = StatsAnalysisViewAt<"/stats/content">;
export type EngagementAnalysisView = StatsAnalysisViewAt<"/stats/engagement">;
export type GrowthAnalysisView = StatsAnalysisViewAt<"/stats/growth">;
export type LearningAnalysisView = StatsAnalysisViewAt<"/stats/learning">;
export type OutcomesAnalysisView = StatsAnalysisViewAt<"/stats/outcomes">;

export function getStatsAnalysisView<Path extends StatsAnalysisPath>({
  path,
  value,
}: {
  path: Path;
  value?: string | string[];
}): StatsAnalysisViewAt<Path> {
  const requestedId = Array.isArray(value) ? value[0] : value;

  const views = STATS_ANALYSIS_GROUPS.flatMap((group) => [...group.views]).filter(
    (view): view is StatsAnalysisViewAt<Path> => view.path === path,
  );

  const selectedView = views.find((view) => view.id === requestedId) ?? views[0];

  if (!selectedView) {
    throw new Error(`Stats route has no default analysis: ${path}`);
  }

  return selectedView;
}
