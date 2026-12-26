import { CompanyGate } from "@/components/app/company-gate";
import { LessonPlayerSkeleton } from "@zoonk/learner-web/lesson/lesson-player-skeleton";
import { Suspense } from "react";

export default function TryLayout({
  children,
  params,
}: LayoutProps<"/[lang]/c/[company]/courses">) {
  return (
    <Suspense fallback={<LessonPlayerSkeleton />}>
      <CompanyGate params={params}>{children}</CompanyGate>
    </Suspense>
  );
}
