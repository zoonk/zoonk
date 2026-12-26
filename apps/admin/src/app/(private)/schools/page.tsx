import { AdminPage, AdminPageBody, AdminPageHeader, AdminToolbar } from "@/components/admin-page";
import { AdminSearch, AdminSearchSkeleton } from "@/components/admin-search";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { Suspense } from "react";
import { AddSchoolButton } from "./add-school";
import { SchoolList, SchoolListSkeleton, SchoolViews } from "./school-list";

export const metadata: Metadata = { title: "Schools" };

export default function SchoolsPage({ searchParams }: PageProps<"/schools">) {
  return (
    <AdminPage>
      <AdminPageHeader actions={<AddSchoolButton />} title="Schools" />

      <AdminPageBody>
        <AdminToolbar>
          <Suspense fallback={<AdminSearchSkeleton />}>
            <AdminSearch placeholder="Search by name or town…" />
          </Suspense>
          <Suspense fallback={<Skeleton className="h-7.5 w-72" />}>
            <SchoolViews searchParams={searchParams} />
          </Suspense>
        </AdminToolbar>

        <Suspense fallback={<SchoolListSkeleton />}>
          <SchoolList searchParams={searchParams} />
        </Suspense>
      </AdminPageBody>
    </AdminPage>
  );
}
