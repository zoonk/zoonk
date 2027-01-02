import { SchoolOnly } from "@/components/app/school-only";
import { SettingsPage } from "@/components/settings/settings-page";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { NoYear } from "@/components/year/no-year";
import { readShownYear } from "@/components/year/read-shown-year";
import { YearScreen } from "@/components/year/year-screen";
import { canChangeRules, canKeepClasses } from "@/lib/can-open";
import { PageTab, PageTabs, PageTabsGroup } from "@zoonk/learn/_components/page-tabs";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "The months a school teaches in.", message: "School year" }) };
}

type Search = Pick<PageProps<"/[lang]/settings/year">, "searchParams">;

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

export default async function SchoolYearPage({ searchParams }: PageProps<"/[lang]/settings/year">) {
  const t = await getExtracted();

  return (
    <SettingsPage
      title={t({ description: "The months a school teaches in.", message: "School year" })}
    >
      <Suspense fallback={<ListSkeleton />}>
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
