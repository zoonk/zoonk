import { SchoolOnly } from "@/components/app/school-only";
import { SchoolRootPage } from "@/components/app/school-page";
import { nameGrades } from "@/components/classes/name-grades";
import { NoClasses } from "@/components/classes/no-classes";
import { OwnClasses } from "@/components/classes/own-classes";
import { SchoolClasses } from "@/components/classes/school-classes";
import { canKeepClasses } from "@/lib/can-open";
import { getCurrentSchool } from "@/lib/current-school";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClasses } from "@zoonk/core/schools/classes/get-classes";
import { getToday } from "@zoonk/core/schools/day/get-day";
import { listComingLessons } from "@zoonk/core/schools/teaching/get-plan-list";
import { getSchoolDay } from "@zoonk/core/schools/today/get-school-day";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PictureCardSkeleton, PictureCards } from "@zoonk/learn/_components/picture-card";
import { LearnLink } from "@zoonk/learn/learn-link";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

const CARDS = ["a", "b", "c", "d"];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({ description: "The groups of students a school teaches.", message: "Classes" }),
  };
}

/** A teacher's own, in every school of theirs. */
async function readOwn() {
  const today = await getToday();

  return today.status === "ready" && today.data.classes.length > 0
    ? { coming: await listComingLessons(), today: today.data }
    : null;
}

async function Classes({
  canAdd,
  schoolId,
  seesDay,
}: {
  canAdd: boolean;
  schoolId: string;
  seesDay: boolean;
}) {
  const [t, language, answer, own] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getClasses({ schoolId }),
    readOwn(),
  ]);

  const data = readyOrMissing(answer);
  const others = data.classes.filter(({ subjects }) => !subjects.some(({ isMine }) => isMine));

  if (!own && others.length === 0) {
    return <NoClasses canAdd={canAdd} />;
  }

  const day = others.length > 0 && seesDay ? await getSchoolDay({ schoolId }) : null;

  const nobody = t({ description: "A subject that has no teacher.", message: "No teacher yet" });

  const all = others.length > 0 && (
    <SchoolClasses
      day={day?.status === "ready" ? day.data : null}
      grades={nameGrades({ classes: others, data, language, nobody })}
    />
  );

  if (!own) {
    return all;
  }

  return (
    <div className="flex flex-col gap-10">
      <OwnClasses {...own} />
      {all && (
        <PageSection>
          <PageSectionTitle>
            {t({
              description: "Over a school's classes that somebody doesn't teach, under their own.",
              message: "The others",
            })}
          </PageSectionTitle>
          {all}
        </PageSection>
      )}
    </div>
  );
}

/** There from the first class on. Before it, the page's own button makes one. */
async function NewClassLink() {
  const [t, current] = await Promise.all([getExtracted(), getCurrentSchool()]);

  if (!current || !canKeepClasses(current.areas)) {
    return null;
  }

  const answer = await getClasses({ schoolId: current.school.id });

  return (
    answer.status === "ready" &&
    answer.data.classes.length > 0 && (
      <LearnLink
        aria-label={t("New class")}
        className={buttonVariants({ size: "sm", variant: "outline" })}
        href="/classes/new"
      >
        <PlusIcon aria-hidden="true" />
        <span className="max-sm:hidden">{t("New class")}</span>
      </LearnLink>
    )
  );
}

export default async function ClassesPage() {
  const t = await getExtracted();

  return (
    <SchoolRootPage
      action={
        <Suspense fallback={null}>
          <NewClassLink />
        </Suspense>
      }
      title={t({ description: "The groups of students a school teaches.", message: "Classes" })}
    >
      <Suspense
        fallback={
          <PictureCards aria-hidden="true">
            {CARDS.map((card) => (
              <PictureCardSkeleton key={card} />
            ))}
          </PictureCards>
        }
      >
        <SchoolOnly
          can={({ classes }, { kind }) => classes !== undefined && kind !== "network"}
          next="/classes"
        >
          {({ areas, school }) => (
            <Classes
              canAdd={canKeepClasses(areas)}
              schoolId={school.id}
              seesDay={areas.attendance !== undefined}
            />
          )}
        </SchoolOnly>
      </Suspense>
    </SchoolRootPage>
  );
}
