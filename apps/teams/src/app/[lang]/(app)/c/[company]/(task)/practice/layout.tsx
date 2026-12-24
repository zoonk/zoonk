import { CompanyGate } from "@/components/app/company-gate";
import { PracticeSkeleton } from "@/components/practice/practice-skeleton";
import { Suspense } from "react";

/** A practice, full screen, without the company's frame. */
export default function PracticeLayout({
  children,
  params,
}: LayoutProps<"/[lang]/c/[company]/practice">) {
  return (
    <Suspense fallback={<PracticeSkeleton />}>
      <CompanyGate params={params}>{children}</CompanyGate>
    </Suspense>
  );
}
