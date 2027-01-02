import { CompanyProvider } from "@/components/app/company-context";
import { CompanyDoor } from "@/components/app/company-door";
import { CompanyFrame } from "@/components/app/company-frame";
import { openCompany } from "@/lib/open-company";
import { LearnerClock } from "@zoonk/learner-web/components/learner/learner-clock";
import { AppPageHistory } from "@zoonk/learner-web/frame/app-page-history";

/**
 * One frame, so the sidebar and the bars stay mounted while its pages change. Nothing here waits or streams, so the first
 * paint has the page's own title and rows, and the first part to arrive is the page.
 */
export default function PlacesLayout({ children, params }: LayoutProps<"/[lang]/c/[company]">) {
  return (
    <CompanyProvider opening={openCompany(params)}>
      <CompanyDoor />
      <AppPageHistory />
      <LearnerClock>
        <CompanyFrame>{children}</CompanyFrame>
      </LearnerClock>
    </CompanyProvider>
  );
}
