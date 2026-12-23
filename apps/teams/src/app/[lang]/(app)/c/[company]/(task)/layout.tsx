import { CompanyGate } from "@/components/app/company-gate";
import { PracticeSkeleton } from "@/components/practice/practice-skeleton";
import { Suspense } from "react";

/** Full-screen tasks, without the company's frame. */
export default function TaskLayout({ children, params }: LayoutProps<"/[lang]/c/[company]">) {
  return (
    <Suspense fallback={<PracticeSkeleton />}>
      <CompanyGate params={params}>{children}</CompanyGate>
    </Suspense>
  );
}
