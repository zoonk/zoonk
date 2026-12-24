import { CompanyGate } from "@/components/app/company-gate";
import { StepSkeleton } from "@/components/steps/step-page";
import { Suspense } from "react";

/** Full screens that set a company up, with no sidebar around them. */
export default function StepsLayout({ children, params }: LayoutProps<"/[lang]/c/[company]">) {
  return (
    <Suspense fallback={<StepSkeleton />}>
      <CompanyGate isTask={false} params={params}>
        {children}
      </CompanyGate>
    </Suspense>
  );
}
