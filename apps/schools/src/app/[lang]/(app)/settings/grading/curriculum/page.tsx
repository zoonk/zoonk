import { SchoolOnly } from "@/components/app/school-only";
import {
  CurriculumChoices,
  CurriculumChoicesSkeleton,
} from "@/components/grading/curriculum-choices";
import { readCurrentYearId } from "@/components/grading/read-grading";
import { SettingsPage } from "@/components/settings/settings-page";
import { canChangeRules } from "@/lib/can-open";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { readName } from "@zoonk/core/schools/places/place-words";
import { getCurricula } from "@zoonk/core/schools/settings/get-settings";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("What each subject follows") };
}

async function Choices({ schoolId }: { schoolId: string }) {
  const [language, yearId] = await Promise.all([getAppLocale(), readCurrentYearId(schoolId)]);

  const { curricula, followed, languages, own, stages, subjects } = readyOrMissing(
    await getCurricula({ yearId }),
  );

  const read = (name: Record<string, string>) => readName({ language, languages, name });

  return (
    <CurriculumChoices
      followed={followed}
      options={[
        ...own.map((option) => ({ ...option, isOwn: true })),
        ...curricula.map((option) => ({ ...option, isOwn: false })),
      ]}
      stages={stages.map(({ grades, key, name }) => ({
        grades: grades.map((grade) => grade.key),
        key,
        name: read(name),
      }))}
      subjects={subjects.map(({ key, name }) => ({ key, name: read(name) }))}
      yearId={yearId}
    />
  );
}

export default async function CurriculumPage() {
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
      title={t("What each subject follows")}
    >
      <Suspense fallback={<CurriculumChoicesSkeleton />}>
        <SchoolOnly can={canChangeRules} next="/settings/grading/curriculum">
          {({ school }) => <Choices schoolId={school.id} />}
        </SchoolOnly>
      </Suspense>
    </SettingsPage>
  );
}
