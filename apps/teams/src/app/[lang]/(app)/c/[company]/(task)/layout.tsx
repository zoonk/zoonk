import { CompanyGate } from "@/components/app/company-gate";
import { LessonPlayerSkeleton } from "@zoonk/learner-web/lesson/lesson-player-skeleton";
import { Suspense } from "react";

/** Full-screen tasks, without the company's frame. */
export default function TaskLayout({ children, params }: LayoutProps<"/[lang]/c/[company]">) {
  return (
    <Suspense fallback={<LessonPlayerSkeleton />}>
      <CompanyGate params={params}>{children}</CompanyGate>
    </Suspense>
  );
}
