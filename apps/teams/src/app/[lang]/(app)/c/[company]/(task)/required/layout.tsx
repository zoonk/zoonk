import { CompanyGate } from "@/components/app/company-gate";
import { LessonPlayerSkeleton } from "@zoonk/learner-web/lesson/lesson-player-skeleton";
import { Suspense } from "react";

export default function ReadLawLayout({
  children,
  params,
}: LayoutProps<"/[lang]/c/[company]/required">) {
  return (
    <Suspense fallback={<LessonPlayerSkeleton />}>
      <CompanyGate isTask={false} params={params}>
        {children}
      </CompanyGate>
    </Suspense>
  );
}
