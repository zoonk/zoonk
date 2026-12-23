import { AdminPage, AdminPageBody, AdminPageHeader, AdminToolbar } from "@/components/admin-page";
import { AdminSearch, AdminSearchSkeleton } from "@/components/admin-search";
import { type Metadata } from "next";
import { Suspense } from "react";
import { AddWebsitesButton } from "./add-websites-button";
import { CompanyList, CompanyListSkeleton } from "./company-list";

export const metadata: Metadata = { title: "Company pages" };

export default function CompaniesPage({ searchParams }: PageProps<"/companies">) {
  return (
    <AdminPage>
      <AdminPageHeader actions={<AddWebsitesButton />} title="Company pages" />

      <AdminPageBody>
        <AdminToolbar>
          <Suspense fallback={<AdminSearchSkeleton />}>
            <AdminSearch placeholder="Search by name or website…" />
          </Suspense>
        </AdminToolbar>

        <Suspense fallback={<CompanyListSkeleton />}>
          <CompanyList searchParams={searchParams} />
        </Suspense>
      </AdminPageBody>
    </AdminPage>
  );
}
