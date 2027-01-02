import { SchoolOnly } from "@/components/app/school-only";
import { HelperSettings } from "@/components/settings/helper-settings";
import { SettingsPage } from "@/components/settings/settings-page";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { canChangeRules, canSetStudentLogins } from "@/lib/can-open";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getHelperSettings } from "@zoonk/core/schools/schools/get-safety-settings";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Who students can ask for") };
}

async function Helpers({ schoolId }: { schoolId: string }) {
  const settings = readyOrMissing(await getHelperSettings({ schoolId }));
  return <HelperSettings key={schoolId} schoolId={schoolId} settings={settings} />;
}

export default async function HelperSettingsPage() {
  const t = await getExtracted();

  return (
    <SettingsPage
      back={{ href: "/settings/students", label: t("Students") }}
      title={t("Who students can ask for")}
    >
      <Suspense fallback={<ListSkeleton />}>
        <SchoolOnly
          can={(areas) => canChangeRules(areas) && canSetStudentLogins(areas)}
          next="/settings/talk"
        >
          {({ school }) => <Helpers schoolId={school.id} />}
        </SchoolOnly>
      </Suspense>
    </SettingsPage>
  );
}
