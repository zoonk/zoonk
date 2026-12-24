import { CompanyProvider } from "@/components/app/company-context";
import { CompanyDoor } from "@/components/app/company-door";
import { CompanyFrame } from "@/components/app/company-frame";
import { openCompany } from "@/lib/open-company";
import { LearnerClock } from "@zoonk/learner-web/components/learner/learner-clock";
import { Suspense } from "react";

/**
 * One frame, so the sidebar and the bars stay mounted while its pages change. Nothing here waits, so the first paint has
 * the page's own title and rows, and what's read for the page shows after one wait and not two.
 */
export default function PlacesLayout({ children, params }: LayoutProps<"/[lang]/c/[company]">) {
  return (
    <CompanyProvider company={openCompany(params)}>
      <Suspense fallback={null}>
        <CompanyDoor params={params} />
      </Suspense>
      <LearnerClock>
        <CompanyFrame>{children}</CompanyFrame>
      </LearnerClock>
    </CompanyProvider>
  );
}
