import { SchoolOnly } from "@/components/app/school-only";
import { DataView, DataViewSkeleton } from "@/components/data/data-view";
import { SettingsPage } from "@/components/settings/settings-page";
import { canTakeRecords } from "@/lib/can-open";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Students’ data") };
}

export default async function DataPage() {
  const t = await getExtracted();

  return (
    <SettingsPage
      title={t({
        description: "The page on how a school's records are kept, and how to take them.",
        message: "Students’ data",
      })}
    >
      <Suspense fallback={<DataViewSkeleton />}>
        <SchoolOnly can={canTakeRecords} next="/settings/data">
          {({ school }) => <DataView keepsRecords={school.keepsRecords} schoolId={school.id} />}
        </SchoolOnly>
      </Suspense>
    </SettingsPage>
  );
}
