import { CompanyGate } from "@/components/app/company-gate";
import { Suspense } from "react";

export default function ProofLayout({
  children,
  params,
}: LayoutProps<"/[lang]/c/[company]/proof">) {
  return (
    <Suspense fallback={null}>
      <CompanyGate params={params}>{children}</CompanyGate>
    </Suspense>
  );
}
