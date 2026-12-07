import { AdminPage, AdminPageBody, AdminPageHeader, AdminToolbar } from "@/components/admin-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { Suspense } from "react";
import { RecordingList, RecordingListSkeleton, RecordingViews } from "./recording-list";

export const metadata: Metadata = { title: "Disputed recordings" };

export default function DisputedRecordingsPage({
  searchParams,
}: PageProps<"/feedback/recordings">) {
  return (
    <AdminPage>
      <AdminPageHeader title="Disputed recordings" />

      <AdminPageBody>
        <AdminToolbar>
          <Suspense fallback={<Skeleton className="h-7.5 w-48" />}>
            <RecordingViews searchParams={searchParams} />
          </Suspense>
        </AdminToolbar>

        <Suspense fallback={<RecordingListSkeleton />}>
          <RecordingList searchParams={searchParams} />
        </Suspense>
      </AdminPageBody>
    </AdminPage>
  );
}
