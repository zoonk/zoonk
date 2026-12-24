import { CompanyFrame } from "@/components/app/company-frame";
import { CompanyGate } from "@/components/app/company-gate";
import { CompanyRootPage } from "@/components/app/company-page";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PendingTitle } from "@zoonk/learn/shell/place-page";
import { Suspense } from "react";

/** One frame, so the sidebar and the bars stay mounted while its pages change. */
export default function PlacesLayout({ children, params }: LayoutProps<"/[lang]/c/[company]">) {
  return (
    <Suspense
      fallback={
        <CompanyFrame>
          <CompanyRootPage title={<PendingTitle />}>
            <RowsSkeleton />
          </CompanyRootPage>
        </CompanyFrame>
      }
    >
      <CompanyGate isTask={false} params={params}>
        <CompanyFrame>{children}</CompanyFrame>
      </CompanyGate>
    </Suspense>
  );
}
