import { CompanyGate } from "@/components/app/company-gate";
import { StepPage } from "@/components/steps/step-page";
import { Suspense } from "react";

/** Full screens that set a company up, with no sidebar around them. */
export default function StepsLayout({ children, params }: LayoutProps<"/[lang]/c/[company]">) {
  return (
    <Suspense fallback={<StepPage title="" />}>
      <CompanyGate isTask={false} params={params}>
        {children}
      </CompanyGate>
    </Suspense>
  );
}
