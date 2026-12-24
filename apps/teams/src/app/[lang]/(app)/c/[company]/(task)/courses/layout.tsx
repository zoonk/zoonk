import { CompanyGate } from "@/components/app/company-gate";
import { LessonPlayerSkeleton } from "@zoonk/learner-web/lesson/lesson-player-skeleton";
import { Suspense } from "react";

/** A lesson tried by whoever writes it, full screen, without the company's frame. */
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
