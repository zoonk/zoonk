import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { StatsPage } from "../_components/stats-page";
import { ActivityContent, ActivityContentSkeleton } from "./activity-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    description: t("The days you studied, lessons finished and time spent learning."),
    title: t("Activity"),
  };
}

export default async function ActivityPage() {
  const t = await getExtracted();

  return (
    <>
      <PageStyles file="[lang]/(app)/(stats)/activity/page.tsx" />
      <StatsPage title={t("Activity")}>
        <Suspense fallback={<ActivityContentSkeleton />}>
          <ActivityContent />
        </Suspense>
      </StatsPage>
    </>
  );
}
