import { AdminPage, AdminPageBody, AdminPageHeader } from "@/components/admin-page";
import { type Metadata } from "next";
import { Suspense } from "react";
import { LawChangeList, LawChangeListSkeleton } from "./law-change-list";

export const metadata: Metadata = { title: "Law changes" };

export default function LawChangesPage() {
  return (
    <AdminPage>
      <AdminPageHeader title="Law changes">
        Official pages that say something new since we checked our cards. Fix the card first when
        what it says is now wrong.
      </AdminPageHeader>

      <AdminPageBody>
        <Suspense fallback={<LawChangeListSkeleton />}>
          <LawChangeList />
        </Suspense>
      </AdminPageBody>
    </AdminPage>
  );
}
