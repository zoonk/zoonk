import { type Metadata } from "next";
import { StatsMetricsPage } from "../_components/stats-metrics-page";
import { LearningMetrics } from "./learning-metrics";

export const metadata: Metadata = { title: "Learning Stats" };

export default function LearningPage({ searchParams }: PageProps<"/stats/learning">) {
  return (
    <StatsMetricsPage
      metrics={LearningMetrics}
      path="/stats/learning"
      searchParams={searchParams}
    />
  );
}
