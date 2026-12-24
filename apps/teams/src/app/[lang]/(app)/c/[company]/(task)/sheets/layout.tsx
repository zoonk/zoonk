import { CompanyGate } from "@/components/app/company-gate";
import { Suspense } from "react";

/** Certificates on paper, without the company's frame. */
export default function SheetsLayout({
  children,
  params,
}: LayoutProps<"/[lang]/c/[company]/sheets">) {
  return (
    <Suspense fallback={null}>
      <CompanyGate params={params}>{children}</CompanyGate>
    </Suspense>
  );
}
