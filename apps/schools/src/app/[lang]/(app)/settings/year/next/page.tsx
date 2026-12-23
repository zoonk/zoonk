import { SchoolOnly } from "@/components/app/school-only";
import { SettingsPage } from "@/components/settings/settings-page";
import { NextYear, NextYearSkeleton } from "@/components/year/next-year";
import { canKeepClasses } from "@/lib/can-open";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { readName } from "@zoonk/core/schools/places/place-words";
import { getNextYear } from "@zoonk/core/schools/years/get-years";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Next year") };
}

/** Nothing until the office says, when more than one class could take them. */
function toShown(to: "leaves" | "new" | "unclear" | { classId: string }): string {
  if (typeof to === "object") {
    return to.classId;
  }

  return to === "unclear" ? "" : to;
}

async function Next({
  searchParams,
}: Pick<PageProps<"/[lang]/settings/year/next">, "searchParams">) {
  const [language, { from }] = await Promise.all([getAppLocale(), searchParams]);

  if (!isUuid(from)) {
    notFound();
  }

  const { classes, grades, groups, languages, next } = readyOrMissing(
    await getNextYear({ yearId: from }),
  );

  if (!next || next.isMade) {
    return redirect({ href: "/settings/year", locale: language });
  }

  const toGrade = (key: string) => grades.find((grade) => grade.key === key)?.name ?? {};

  return (
    <NextYear
      classes={classes}
      groups={groups.map(({ students, to, ...group }) => ({
        ...group,
        gradeName:
          groups.filter(({ classId }) => classId === group.classId).length > 1
            ? readName({ language, languages, name: toGrade(group.gradeKey) })
            : null,
        students: students.map(({ enrollmentId, familyName, givenName, stays }) => ({
          id: enrollmentId,
          name: [givenName, familyName].filter(Boolean).join(" "),
          stays,
        })),
        to: toShown(to),
      }))}
      name={next.name}
      yearId={from}
    />
  );
}

export default async function NextYearPage({
  searchParams,
}: PageProps<"/[lang]/settings/year/next">) {
  const t = await getExtracted();

  return (
    <SettingsPage
      back={{
        href: "/settings/year",
        label: t({ description: "The months a school teaches in.", message: "School year" }),
      }}
      title={t("Next year")}
      wide
    >
      <Suspense fallback={<NextYearSkeleton />}>
        <SchoolOnly can={canKeepClasses} next="/settings/year">
          {() => <Next searchParams={searchParams} />}
        </SchoolOnly>
      </Suspense>
    </SettingsPage>
  );
}
