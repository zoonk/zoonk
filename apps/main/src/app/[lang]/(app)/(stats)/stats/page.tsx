import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { StatsPage } from "../_components/stats-page";
import { StatsOverview, StatsOverviewSkeleton } from "./stats-overview";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    description: t("Your belt, Energy, days studied, right answers and when you do best."),
    title: t("Statistics"),
  };
}

export default async function StatisticsPage() {
  const t = await getExtracted();

  return (
    <>
      <PageStyles file="[lang]/(app)/(stats)/stats/page.tsx" />
      <StatsPage title={t("Statistics")}>
        <Suspense fallback={<StatsOverviewSkeleton />}>
          <StatsOverview />
        </Suspense>
      </StatsPage>
    </>
  );
}
