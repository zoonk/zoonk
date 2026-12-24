import { CompanyGate } from "@/components/app/company-gate";
import { PracticeSkeleton } from "@/components/practice/practice-skeleton";
import { Suspense } from "react";

/** A photo and four facts, full screen. */
export default function AddCertificateLayout({
  children,
  params,
}: LayoutProps<"/[lang]/c/[company]/add-certificate">) {
  return (
    <Suspense fallback={<PracticeSkeleton />}>
      <CompanyGate params={params}>{children}</CompanyGate>
    </Suspense>
  );
}
