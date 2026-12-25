import { type Metadata } from "next";
import { StatsMetricsPage } from "../_components/stats-metrics-page";
import { ContentMetrics } from "./content-metrics";

export const metadata: Metadata = { title: "Content Stats" };

export default function ContentPage({ searchParams }: PageProps<"/stats/content">) {
  return (
    <StatsMetricsPage metrics={ContentMetrics} path="/stats/content" searchParams={searchParams} />
  );
}
