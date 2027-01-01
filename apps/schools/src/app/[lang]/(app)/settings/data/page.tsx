import { SchoolOnly } from "@/components/app/school-only";
import { DataView, DataViewSkeleton } from "@/components/data/data-view";
import { SettingPageLink } from "@/components/settings/setting-pages";
import { SettingsPage } from "@/components/settings/settings-page";
import { canTakeRecords } from "@/lib/can-open";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Records") };
}

export default async function DataPage() {
  const t = await getExtracted();

  return (
    <SettingsPage
      title={t({
        description: "The page on how a school's records are kept, and how to take them.",
        message: "Records",
      })}
    >
      <Suspense fallback={<DataViewSkeleton />}>
        <SchoolOnly can={canTakeRecords} next="/settings/data">
          {({ school, areas }) => (
            <div className="flex flex-col gap-7">
              <DataView
                hasFamilies={school.hasFamilies}
                keepsRecords={school.keepsRecords}
                schoolId={school.id}
              />
              <ListGroup className="empty:hidden">
                {areas.history !== undefined && <SettingPageLink setting="history" />}
              </ListGroup>
            </div>
          )}
        </SchoolOnly>
      </Suspense>
    </SettingsPage>
  );
}
