import { AdminPage, AdminPageBody, AdminPageHeader, AdminToolbar } from "@/components/admin-page";
import { AdminSearch, AdminSearchSkeleton } from "@/components/admin-search";
import { type Metadata } from "next";
import { Suspense } from "react";
import { NewPageButton } from "../page-requests/new-page-button";
import { PageRequestList } from "../page-requests/page-request-list";
import { ExamList, ExamListSkeleton } from "./exam-list";

export const metadata: Metadata = { title: "Exams" };

export default function ExamsPage({ searchParams }: PageProps<"/exams">) {
  return (
    <AdminPage>
      <AdminPageHeader actions={<NewPageButton kind="exam" />} title="Exams" />

      <AdminPageBody>
        <AdminToolbar>
          <Suspense fallback={<AdminSearchSkeleton />}>
            <AdminSearch placeholder="Search by name or job…" />
          </Suspense>
        </AdminToolbar>

        <Suspense>
          <PageRequestList kind="exam" />
        </Suspense>

        <Suspense fallback={<ExamListSkeleton />}>
          <ExamList searchParams={searchParams} />
        </Suspense>
      </AdminPageBody>
    </AdminPage>
  );
}
