import { CompanyGate } from "@/components/app/company-gate";
import { Suspense } from "react";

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
