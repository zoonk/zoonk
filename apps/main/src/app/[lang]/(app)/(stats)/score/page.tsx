import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { StatsPage } from "../_components/stats-page";
import { ScoreChartPreload } from "./score-chart-preload";
import { ScoreContent, ScoreContentSkeleton } from "./score-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    description: t("See your answer accuracy and weekly trend over the past 90 days."),
    title: t({
      description: "[accuracy-rate] The share of answers that were correct.",
      message: "Right answers",
    }),
  };
}

export default async function ScorePage() {
  const t = await getExtracted();

  return (
    <>
      <PageStyles file="[lang]/(app)/(stats)/score/page.tsx" />
      <StatsPage
        title={t({
          description: "[accuracy-rate] The share of answers that were correct.",
          message: "Right answers",
        })}
      >
        <ScoreChartPreload />
        <Suspense fallback={<ScoreContentSkeleton />}>
          <ScoreContent />
        </Suspense>
      </StatsPage>
    </>
  );
}
