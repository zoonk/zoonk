import { DashboardRootPage } from "@/components/dashboard/dashboard-page";
import { LessonNumbersList } from "@/components/dashboard/lesson-numbers";
import { NoNumbers } from "@/components/dashboard/no-numbers";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { getLessonNumbers } from "@zoonk/core/brands/numbers/get-lesson-numbers";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

async function Numbers() {
  const { lessons } = await getLessonNumbers().then(readyOrMissing);
  return lessons.length > 0 ? <LessonNumbersList lessons={lessons} /> : <NoNumbers />;
}

export default async function NumbersPage() {
  const t = await getExtracted();

  return (
    <DashboardRootPage title={t("Numbers")}>
      <Suspense fallback={<RowsSkeleton />}>
        <Numbers />
      </Suspense>
    </DashboardRootPage>
  );
}
