import { CompanyGate } from "@/components/app/company-gate";
import { LessonPlayerSkeleton } from "@zoonk/learner-web/lesson/lesson-player-skeleton";
import { Suspense } from "react";

/** A lesson of a law's course, read before it's given: full screen, without the company's frame. */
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
