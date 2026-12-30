import { AdminPage, AdminPageBody, AdminPageHeader } from "@/components/admin-page";
import { type Metadata } from "next";
import { Suspense } from "react";
import { ReportList, ReportListSkeleton } from "./report-list";

export const metadata: Metadata = { title: "Reported pages" };

export default function ReportsPage() {
  return (
    <AdminPage>
      <AdminPageHeader title="Reported pages" />

      <AdminPageBody>
        <Suspense fallback={<ReportListSkeleton />}>
          <ReportList />
        </Suspense>
      </AdminPageBody>
    </AdminPage>
  );
}
