import { AdminPage, AdminPageBody, AdminPageHeader } from "@/components/admin-page";
import { type Metadata } from "next";
import { Suspense } from "react";
import { DisputeList, DisputeListSkeleton } from "./dispute-list";
import { SettledList } from "./settled-list";

export const metadata: Metadata = { title: "Page disputes" };

export default function PageDisputesPage() {
  return (
    <AdminPage>
      <AdminPageHeader title="Page disputes">
        Two people proved a company&apos;s website is theirs. Write to both, then pick who runs its
        page.
      </AdminPageHeader>

      <AdminPageBody>
        <Suspense fallback={<DisputeListSkeleton />}>
          <DisputeList />
          <SettledList />
        </Suspense>
      </AdminPageBody>
    </AdminPage>
  );
}
