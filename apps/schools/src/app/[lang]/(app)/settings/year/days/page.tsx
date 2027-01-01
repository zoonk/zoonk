import { SchoolOnly } from "@/components/app/school-only";
import { SettingsPage } from "@/components/settings/settings-page";
import { AddDays } from "@/components/year/add-days";
import { NoYear } from "@/components/year/no-year";
import { readShownYear } from "@/components/year/read-shown-year";
import { YearDays, YearDaysSkeleton } from "@/components/year/year-days";
import { canChangeRules, canKeepClasses } from "@/lib/can-open";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Days without class") };
}

export default async function DaysPage({ searchParams }: PageProps<"/[lang]/settings/year/days">) {
  const t = await getExtracted();
  const title = t("Days without class");
  const label = t({ description: "The months a school teaches in.", message: "School year" });

  return (
    <Suspense
      fallback={
        <SettingsPage back={{ href: "/settings/year", label }} title={title} wide>
          <YearDaysSkeleton />
        </SettingsPage>
      }
    >
      <SchoolOnly can={canKeepClasses} next="/settings/year/days">
        {async ({ areas, school }) => {
          const shown = await readShownYear({ schoolId: school.id, searchParams });
          const year = shown?.year;

          return (
            <SettingsPage
              back={{ href: year ? `/settings/year?year=${year.id}` : "/settings/year", label }}
              title={title}
              renderAction={(size) =>
                year && year.state !== "closed" && <AddDays size={size} year={year} />
              }
              wide
            >
              {year ? (
                <YearDays key={year.id} year={year} />
              ) : (
                <NoYear canSetUp={canChangeRules(areas)} schoolId={school.id} />
              )}
            </SettingsPage>
          );
        }}
      </SchoolOnly>
    </Suspense>
  );
}
