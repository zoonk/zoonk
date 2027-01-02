import { SchoolOnly } from "@/components/app/school-only";
import { SchoolRootPage } from "@/components/app/school-page";
import { FoundItems } from "@/components/library/found-items";
import { LibraryHome } from "@/components/library/library-home";
import { LibrarySearch } from "@/components/library/library-search";
import { MakeInstead, NothingFound } from "@/components/library/nothing-found";
import { CardsSkeleton } from "@/components/library/page-skeleton";
import { canUseLibrary } from "@/lib/can-open";
import { type CurrentSchool } from "@/lib/current-school";
import { listFileClasses } from "@/lib/file-classes";
import { getGradeNames } from "@/lib/grade-names";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { findInLibrary } from "@zoonk/core/schools/library/find-in-library";
import { getLibraryHome } from "@zoonk/core/schools/library/get-library";
import { getQuestionShelf } from "@zoonk/core/schools/library/get-question-shelf";
import { listLibrarySubjects } from "@zoonk/core/schools/library/get-subject-shelf";
import { findPlace } from "@zoonk/core/schools/places/find-place";
import { getTraining } from "@zoonk/core/schools/training/get-training";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Search = Pick<PageProps<"/[lang]/library">, "searchParams">;
type School = CurrentSchool["school"];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "A school's official topics.", message: "Library" }) };
}

async function Found({ find, school: { id: schoolId, place } }: { find: string; school: School }) {
  const language = await getAppLocale();
  const items = readyOrMissing(await findInLibrary({ place, schoolId, typed: find }));

  return items.length > 0 ? (
    <>
      <FoundItems gradeNames={getGradeNames({ language, place })} items={items} />
      <MakeInstead typed={find} />
    </>
  ) : (
    <NothingFound typed={find} />
  );
}

async function Home({ school: { id: schoolId, isForGrownUps, place } }: { school: School }) {
  const language = await getAppLocale();

  const [home, subjects, questions, training] = await Promise.all([
    getLibraryHome({ schoolId }),
    listLibrarySubjects({ isForGrownUps, place, schoolId }),
    getQuestionShelf({ grade: undefined, place, schoolId, subject: undefined }),
    getTraining({ language, schoolId }),
  ]);

  const { next, own, teaches } = readyOrMissing(home);

  return (
    <LibraryHome
      hasOwn={teaches || own.length > 0}
      hasQuestions={questions.status === "ready" && questions.data.gradeKey !== null}
      hasTraining={
        training.status === "ready" &&
        training.data.courses.length + training.data.certificates.length > 0
      }
      languages={findPlace({ code: place }).languages}
      next={next}
      subjects={readyOrMissing(subjects)}
    />
  );
}

async function Library({ school, searchParams }: CurrentSchool & Search) {
  const [t, { find: asked }, classes] = await Promise.all([
    getExtracted(),
    searchParams,
    listFileClasses({ schoolId: school.id }),
  ]);

  const find = typeof asked === "string" ? asked.trim() : "";

  return (
    <LibrarySearch classes={classes} find={find} label={t("What are you teaching?")}>
      {find ? (
        <Found find={find} school={school} />
      ) : (
        <Suspense fallback={<CardsSkeleton />}>
          <Home school={school} />
        </Suspense>
      )}
    </LibrarySearch>
  );
}

export default async function LibraryPage({ searchParams }: Search) {
  const t = await getExtracted();

  return (
    <SchoolRootPage title={t({ description: "A school's official topics.", message: "Library" })}>
      <Suspense fallback={<CardsSkeleton />}>
        <SchoolOnly can={canUseLibrary} next="/library">
          {(current) => <Library {...current} searchParams={searchParams} />}
        </SchoolOnly>
      </Suspense>
    </SchoolRootPage>
  );
}
