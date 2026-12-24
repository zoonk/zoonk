import { CompanyGate } from "@/components/app/company-gate";
import { PracticeSkeleton } from "@/components/practice/practice-skeleton";
import { Suspense } from "react";

/** The end of a course, full screen, without the company's frame. */
export default function FinishLayout({
  children,
  params,
}: LayoutProps<"/[lang]/c/[company]/finish">) {
  return (
    <Suspense fallback={<PracticeSkeleton />}>
      <CompanyGate params={params}>{children}</CompanyGate>
    </Suspense>
  );
}
