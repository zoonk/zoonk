import { SchoolOnly } from "@/components/app/school-only";
import { SchoolRootPage } from "@/components/app/school-page";
import { FoundItems } from "@/components/library/found-items";
import { LibraryHome, LibraryRowsSkeleton } from "@/components/library/library-home";
import { LibrarySearch } from "@/components/library/library-search";
import { ListCredits } from "@/components/library/official-text";
import { QuestionBankRow } from "@/components/library/question-bank-row";
import { TrainingRow } from "@/components/training/training-row";
import { canUseLibrary } from "@/lib/can-open";
import { type CurrentSchool, getCurrentSchool } from "@/lib/current-school";
import { getGradeNames } from "@/lib/grade-names";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { COURSES_PATH } from "@/lib/school-paths";
import { getCourseShelf } from "@zoonk/core/schools/courses/get-course-shelf";
import { findInLibrary } from "@zoonk/core/schools/library/find-in-library";
import { getLibraryHome } from "@zoonk/core/schools/library/get-library";
import { LearnLink } from "@zoonk/learn/learn-link";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Search = Pick<PageProps<"/[lang]/library">, "searchParams">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "A school's official topics.", message: "Library" }) };
}

async function Found({ find, school }: Pick<CurrentSchool, "school"> & { find: string }) {
  const language = await getAppLocale();
  const { id: schoolId, place } = school;
  const items = readyOrMissing(await findInLibrary({ place, schoolId, typed: find }));
  return <FoundItems gradeNames={getGradeNames({ language, place })} items={items} />;
}

/** Only for grades old enough for our own courses: what any class is taught has its course already. */
async function AddCourse() {
  const [t, current] = await Promise.all([getExtracted(), getCurrentSchool()]);

  if (!current || !canUseLibrary(current.areas, current.school)) {
    return null;
  }

  const shelf = await getCourseShelf({ schoolId: current.school.id });

  return (
    shelf.status === "ready" &&
    shelf.data.grade && (
      <LearnLink className={buttonVariants({ size: "lg", variant: "outline" })} href={COURSES_PATH}>
        <PlusIcon aria-hidden="true" data-icon="inline-start" />
        {t("Add a course")}
      </LearnLink>
    )
  );
}

async function Home({ areas, school }: CurrentSchool) {
  const home = readyOrMissing(await getLibraryHome({ schoolId: school.id }));
  return <LibraryHome {...home} givesTests={areas.work === "change"} />;
}

/** The licenses of the official words above, after everything else on the page. */
async function Credits({ schoolId }: { schoolId: string }) {
  const { next } = readyOrMissing(await getLibraryHome({ schoolId }));
  return <ListCredits items={next.map(({ item }) => item)} />;
}

async function Library({ areas, school, searchParams }: CurrentSchool & Search) {
  const { find: asked } = await searchParams;
  const find = typeof asked === "string" ? asked.trim() : "";

  return (
    <LibrarySearch find={find}>
      {find ? (
        <Found find={find} school={school} />
      ) : (
        <div className="flex flex-col gap-10">
          <Suspense fallback={<LibraryRowsSkeleton />}>
            <Home areas={areas} school={school} />
          </Suspense>
          <div className="flex flex-col">
            <Suspense fallback={null}>
              <QuestionBankRow school={school} />
              <TrainingRow schoolId={school.id} />
            </Suspense>
          </div>
          <Suspense fallback={null}>
            <Credits schoolId={school.id} />
          </Suspense>
        </div>
      )}
    </LibrarySearch>
  );
}

export default async function LibraryPage({ searchParams }: Search) {
  const t = await getExtracted();

  return (
    <SchoolRootPage
      action={
        <Suspense fallback={null}>
          <AddCourse />
        </Suspense>
      }
      title={t({ description: "A school's official topics.", message: "Library" })}
    >
      <Suspense fallback={<LibraryRowsSkeleton />}>
        <SchoolOnly can={canUseLibrary} next="/library">
          {(current) => <Library {...current} searchParams={searchParams} />}
        </SchoolOnly>
      </Suspense>
    </SchoolRootPage>
  );
}
