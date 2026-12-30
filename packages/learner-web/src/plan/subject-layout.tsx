import { Suspense } from "react";
import { DetailSkeleton } from "../components/learn/detail-skeleton";
import { SubjectData } from "./subject-data";

/** Only All stages prefetches many subjects together. Other entries send just the requested subject. */
export function SubjectLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<DetailSkeleton bottomBar />}>
      <SubjectData>{children}</SubjectData>
    </Suspense>
  );
}
