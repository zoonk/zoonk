import { SchoolOnly } from "@/components/app/school-only";
import { AiSettings } from "@/components/settings/ai-settings";
import { SettingsPage } from "@/components/settings/settings-page";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { canChangeRules } from "@/lib/can-open";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getAiSettings } from "@zoonk/core/schools/schools/get-safety-settings";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Artificial intelligence") };
}

async function Ai({ schoolId }: { schoolId: string }) {
  const settings = readyOrMissing(await getAiSettings({ schoolId }));
  return <AiSettings key={schoolId} schoolId={schoolId} settings={settings} />;
}

export default async function AiSettingsPage() {
  const t = await getExtracted();

  return (
    <SettingsPage title={t("Artificial intelligence")}>
      <Suspense fallback={<ListSkeleton />}>
        <SchoolOnly can={canChangeRules} next="/settings/ai">
          {({ school }) => <Ai schoolId={school.id} />}
        </SchoolOnly>
      </Suspense>
    </SettingsPage>
  );
}
