import { SchoolOnly } from "@/components/app/school-only";
import { LookForm, LookFormSkeleton } from "@/components/settings/look-form";
import { SettingsPage } from "@/components/settings/settings-page";
import { canChangeRules } from "@/lib/can-open";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSchoolLook } from "@zoonk/core/schools/schools/get-school-look";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Your school") };
}

async function Look({ schoolId }: { schoolId: string }) {
  const look = readyOrMissing(await getSchoolLook({ schoolId }));
  return <LookForm key={schoolId} look={look} schoolId={schoolId} />;
}

export default async function SchoolLookPage() {
  const t = await getExtracted();

  return (
    <SettingsPage title={t("Your school")}>
      <Suspense fallback={<LookFormSkeleton />}>
        <SchoolOnly can={canChangeRules} next="/settings/school">
          {({ school }) => <Look schoolId={school.id} />}
        </SchoolOnly>
      </Suspense>
    </SettingsPage>
  );
}
