import { SchoolOnly } from "@/components/app/school-only";
import { CurriculumList } from "@/components/grading/curriculum-list";
import { GradingScreen, GradingScreenSkeleton } from "@/components/grading/grading-screen";
import { readCurrentYearId } from "@/components/grading/read-grading";
import { CalmTime } from "@/components/marks/calm-time";
import { SettingsPage, SettingsSections } from "@/components/settings/settings-page";
import { canChangeRules } from "@/lib/can-open";
import { nameGrades } from "@/lib/name-grades";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getCalmTime } from "@zoonk/core/schools/marks/get-marks";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { getCurricula, getGrading } from "@zoonk/core/schools/settings/get-settings";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "A school's settings: the official curriculum it follows and how it marks.",
      message: "Curriculum and grading",
    }),
  };
}

async function Grading({ hasFamilies, schoolId }: { hasFamilies: boolean; schoolId: string }) {
  const [language, yearId] = await Promise.all([getAppLocale(), readCurrentYearId(schoolId)]);

  const [curricula, grading, words, calm] = await Promise.all([
    getCurricula({ yearId }),
    getGrading({ yearId }),
    getSchoolWords({ language, schoolId }),
    getCalmTime({ schoolId }),
  ]);

  if (!words) {
    notFound();
  }

  const { curricula: official, followed, languages, own, stages } = readyOrMissing(curricula);
  const { groups, state } = readyOrMissing(grading);
  const read = (name: Record<string, string>) => readName({ language, languages, name });

  const every = stages
    .flatMap(({ grades }) => grades)
    .map(({ key, name }) => ({ key, name: read(name) }));

  const toGrades = (grades: readonly string[]) => nameGrades({ every, grades, locale: language });
  const canChange = state !== "closed";

  const rows = [...official, ...own].flatMap(({ name, publisherId }) => {
    const grades = followed.filter(({ curriculum }) => curriculum === publisherId);

    return grades.length > 0
      ? [{ grades: toGrades(grades.map(({ grade }) => grade)), id: publisherId, name }]
      : [];
  });

  return (
    <SettingsSections>
      <CurriculumList canChange={canChange} followed={rows} />
      <GradingScreen
        canChange={canChange}
        groups={groups.map(({ grades, ...group }) => {
          const keys = grades.map(({ key }) => key);
          return { ...group, grades: keys, name: toGrades(keys) };
        })}
        hasGrades={hasFamilies}
        words={words}
        yearId={yearId}
      />
      <CalmTime
        calmTime={readyOrMissing(calm).calmTime}
        canChange={canChange}
        hasFamilies={hasFamilies}
        schoolId={schoolId}
      />
    </SettingsSections>
  );
}

export default async function GradingPage() {
  const t = await getExtracted();

  return (
    <SettingsPage
      title={t({
        description: "A school's settings: the official curriculum it follows and how it marks.",
        message: "Curriculum and grading",
      })}
    >
      <Suspense fallback={<GradingScreenSkeleton />}>
        <SchoolOnly can={canChangeRules} next="/settings/grading">
          {({ school }) => <Grading hasFamilies={school.hasFamilies} schoolId={school.id} />}
        </SchoolOnly>
      </Suspense>
    </SettingsPage>
  );
}
