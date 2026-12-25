import { type Metadata } from "next";
import { StatsMetricsPage } from "../_components/stats-metrics-page";
import { OutcomeMetrics } from "./outcome-metrics";

export const metadata: Metadata = { title: "Outcome Stats" };

export default function OutcomesPage({ searchParams }: PageProps<"/stats/outcomes">) {
  return (
    <StatsMetricsPage metrics={OutcomeMetrics} path="/stats/outcomes" searchParams={searchParams} />
  );
}
