import { CompanyGate } from "@/components/app/company-gate";
import { Suspense } from "react";

/** Records on paper, without the company's frame. */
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
