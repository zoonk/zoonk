import { SchoolOnly } from "@/components/app/school-only";
import { SettingsPage } from "@/components/settings/settings-page";
import { AddDays } from "@/components/year/add-days";
import { NoYear } from "@/components/year/no-year";
import { toYearView } from "@/components/year/to-year-view";
import { YearScreen, YearScreenSkeleton } from "@/components/year/year-screen";
import { canChangeRules, canKeepClasses } from "@/lib/can-open";
import { getCurrentSchool } from "@/lib/current-school";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSchoolYear, getSchoolYears } from "@zoonk/core/schools/years/get-years";
import { PageTab, PageTabs, PageTabsGroup } from "@zoonk/learn/_components/page-tabs";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "The months a school teaches in.", message: "School year" }) };
}

type Search = Pick<PageProps<"/[lang]/settings/year">, "searchParams">;

/** The year the address asks for, or the one the school is in. Null before it has any. */
async function readShownYear({ schoolId, searchParams }: Search & { schoolId: string }) {
  const [language, { year: asked }, answer] = await Promise.all([
    getAppLocale(),
    searchParams,
    getSchoolYears({ schoolId }),
  ]);

  const { currentId, years } = readyOrMissing(answer);
  const shown = years.find(({ id }) => id === asked) ?? years.find(({ id }) => id === currentId);

  if (!shown) {
    return null;
  }

  const year = readyOrMissing(await getSchoolYear({ language, yearId: shown.id }));
  return { year: toYearView({ language, year }), years };
}

async function Year({ canClose, ...school }: Search & { canClose: boolean; schoolId: string }) {
  const [t, shown] = await Promise.all([getExtracted(), readShownYear(school)]);

  if (!shown) {
    return <NoYear canSetUp={canClose} schoolId={school.schoolId} />;
  }

  const { year, years } = shown;

  const screen = (
    <YearScreen
      canClose={canClose}
      hasNext={years.at(-1)?.id !== year.id}
      key={year.id}
      year={year}
    />
  );

  return years.length > 1 ? (
    <PageTabsGroup>
      <PageTabs label={t("School years")}>
        {years.map(({ id, name }) => (
          <PageTab current={id === year.id} href={`/settings/year?year=${id}`} key={id}>
            {name}
          </PageTab>
        ))}
      </PageTabs>
      {screen}
    </PageTabsGroup>
  ) : (
    screen
  );
}

async function AddDaysAction({ searchParams, size }: Search & { size: "bar" | "sm" }) {
  const current = await getCurrentSchool();

  if (!current || !canKeepClasses(current.areas)) {
    return null;
  }

  const shown = await readShownYear({ schoolId: current.school.id, searchParams });
  return shown && shown.year.state !== "closed" && <AddDays size={size} year={shown.year} />;
}

export default async function SchoolYearPage({ searchParams }: PageProps<"/[lang]/settings/year">) {
  const t = await getExtracted();

  return (
    <SettingsPage
      renderAction={(size) => (
        <Suspense fallback={null}>
          <AddDaysAction searchParams={searchParams} size={size} />
        </Suspense>
      )}
      title={t({ description: "The months a school teaches in.", message: "School year" })}
      wide
    >
      <Suspense fallback={<YearScreenSkeleton />}>
        <SchoolOnly can={canKeepClasses} next="/settings/year">
          {({ areas, school }) => (
            <Year
              canClose={canChangeRules(areas)}
              schoolId={school.id}
              searchParams={searchParams}
            />
          )}
        </SchoolOnly>
      </Suspense>
    </SettingsPage>
  );
}
