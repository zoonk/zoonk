import { SchoolOnly } from "@/components/app/school-only";
import { BringCurriculum } from "@/components/grading/bring-curriculum";
import { readCurrentYearId } from "@/components/grading/read-grading";
import { SettingsPage } from "@/components/settings/settings-page";
import { canChangeRules } from "@/lib/can-open";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { readName } from "@zoonk/core/schools/places/place-words";
import { getCurricula } from "@zoonk/core/schools/settings/get-settings";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Bring your own curriculum") };
}

async function Bring({ schoolId }: { schoolId: string }) {
  const [language, yearId] = await Promise.all([getAppLocale(), readCurrentYearId(schoolId)]);
  const { languages, subjects } = readyOrMissing(await getCurricula({ yearId }));

  return (
    <BringCurriculum
      schoolId={schoolId}
      subjects={subjects.map(({ key, name }) => ({
        key,
        name: readName({ language, languages, name }),
      }))}
      yearId={yearId}
    />
  );
}

export default async function BringCurriculumPage() {
  const t = await getExtracted();

  return (
    <SettingsPage
      back={{
        href: "/settings/grading",
        label: t({
          description: "A school's settings: the official curriculum it follows and how it marks.",
          message: "Curriculum and grading",
        }),
      }}
      title={t("Bring your own curriculum")}
      wide
    >
      <Suspense fallback={<Skeleton className="h-9 w-36 rounded-lg" />}>
        <SchoolOnly can={canChangeRules} next="/settings/grading/bring">
          {({ school }) => <Bring schoolId={school.id} />}
        </SchoolOnly>
      </Suspense>
    </SettingsPage>
  );
}
