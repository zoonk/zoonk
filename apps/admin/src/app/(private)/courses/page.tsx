import { AdminPage, AdminPageBody, AdminPageHeader, AdminToolbar } from "@/components/admin-page";
import { AdminSearch, AdminSearchSkeleton } from "@/components/admin-search";
import { type Metadata } from "next";
import { Suspense } from "react";
import { NewPageButton } from "../page-requests/new-page-button";
import { PageRequestList } from "../page-requests/page-request-list";
import { CourseList, CourseListSkeleton } from "./course-list";

export const metadata: Metadata = { title: "Courses" };

export default function CoursesPage({ searchParams }: PageProps<"/courses">) {
  return (
    <AdminPage>
      <AdminPageHeader actions={<NewPageButton kind="course" />} title="Courses" />

      <AdminPageBody>
        <AdminToolbar>
          <Suspense fallback={<AdminSearchSkeleton />}>
            <AdminSearch placeholder="Search by title…" />
          </Suspense>
        </AdminToolbar>

        <Suspense>
          <PageRequestList kind="course" />
        </Suspense>

        <Suspense fallback={<CourseListSkeleton />}>
          <CourseList searchParams={searchParams} />
        </Suspense>
      </AdminPageBody>
    </AdminPage>
  );
}
