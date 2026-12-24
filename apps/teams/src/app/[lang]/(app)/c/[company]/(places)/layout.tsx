import { CompanyFrame } from "@/components/app/company-frame";
import { CompanyGate } from "@/components/app/company-gate";
import { Suspense } from "react";

/** One frame, so the sidebar and the bars stay mounted while its pages change. */
export default function PlacesLayout({ children, params }: LayoutProps<"/[lang]/c/[company]">) {
  return (
    <Suspense fallback={<CompanyFrame>{null}</CompanyFrame>}>
      <CompanyGate isTask={false} params={params}>
        <CompanyFrame>{children}</CompanyFrame>
      </CompanyGate>
    </Suspense>
  );
}
