import { type Metadata } from "next";
import { StatsMetricsPage } from "../_components/stats-metrics-page";
import { GrowthMetrics } from "./growth-metrics";

export const metadata: Metadata = { title: "Growth Stats" };

export default function GrowthPage({ searchParams }: PageProps<"/stats/growth">) {
  return (
    <StatsMetricsPage metrics={GrowthMetrics} path="/stats/growth" searchParams={searchParams} />
  );
}
