import { SchoolOnly } from "@/components/app/school-only";
import { SchoolRootPage } from "@/components/app/school-page";
import { SettingsList } from "@/components/settings/settings-list";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { canOpenSettings } from "@/lib/can-open";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Settings") };
}

export default async function SettingsHomePage() {
  const t = await getExtracted();

  return (
    <SchoolRootPage measure="column" title={t("Settings")}>
      <Suspense fallback={<ListSkeleton rows={4} />}>
        <SchoolOnly can={canOpenSettings} next="/settings">
          {({ areas, school }) => <SettingsList areas={areas} school={school} />}
        </SchoolOnly>
      </Suspense>
    </SchoolRootPage>
  );
}
