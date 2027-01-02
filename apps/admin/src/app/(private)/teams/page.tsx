import { AdminPage, AdminPageBody, AdminPageHeader, AdminToolbar } from "@/components/admin-page";
import { AdminSearch, AdminSearchSkeleton } from "@/components/admin-search";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { Suspense } from "react";
import { AddTeamButton } from "./add-team";
import { TeamList, TeamListSkeleton, TeamViews } from "./team-list";

export const metadata: Metadata = { title: "Teams" };

export default function TeamsPage({ searchParams }: PageProps<"/teams">) {
  return (
    <AdminPage>
      <AdminPageHeader actions={<AddTeamButton />} title="Teams" />

      <AdminPageBody>
        <AdminToolbar>
          <Suspense fallback={<AdminSearchSkeleton />}>
            <AdminSearch placeholder="Search by name…" />
          </Suspense>
          <Suspense fallback={<Skeleton className="h-7.5 w-72" />}>
            <TeamViews searchParams={searchParams} />
          </Suspense>
        </AdminToolbar>

        <Suspense fallback={<TeamListSkeleton />}>
          <TeamList searchParams={searchParams} />
        </Suspense>
      </AdminPageBody>
    </AdminPage>
  );
}
