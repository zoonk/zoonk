import { DetailSkeleton } from "@zoonk/learner-web/components/learn/detail-skeleton";
import { type Metadata } from "next";
import { Suspense } from "react";
import { SubjectData } from "../subject-data";

export const metadata: Metadata = { title: null };

/** Only Plan prefetches many subjects together. Other entries send just the requested subject. */
export default function SubjectLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<DetailSkeleton bottomBar />}>
      <SubjectData>{children}</SubjectData>
    </Suspense>
  );
}
