import { CompanyGate } from "@/components/app/company-gate";
import { PracticeSkeleton } from "@/components/practice/practice-skeleton";
import { Suspense } from "react";

export default function TogetherLayout({
  children,
  params,
}: LayoutProps<"/[lang]/c/[company]/together">) {
  return (
    <Suspense fallback={<PracticeSkeleton />}>
      <CompanyGate params={params}>{children}</CompanyGate>
    </Suspense>
  );
}
