import { SchoolOnly } from "@/components/app/school-only";
import { SchoolRootPage } from "@/components/app/school-page";
import { FoundItems } from "@/components/library/found-items";
import { LibraryHome, LibraryRowsSkeleton } from "@/components/library/library-home";
import { LibrarySearch } from "@/components/library/library-search";
import { TrainingRow } from "@/components/training/training-row";
import { type CurrentSchool } from "@/lib/current-school";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { COURSES_PATH } from "@/lib/school-paths";
import { findInLibrary } from "@zoonk/core/schools/library/find-in-library";
import { getLibraryHome } from "@zoonk/core/schools/library/get-library";
import { findPlace } from "@zoonk/core/schools/places/find-place";
import { readName } from "@zoonk/core/schools/places/read-name";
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
  const { languages, stages } = findPlace({ code: place });

  const gradeNames = Object.fromEntries(
    stages
      .flatMap(({ grades }) => grades)
      .map(({ key, name }) => [key, readName({ language, languages, name })]),
  );

  return <FoundItems gradeNames={gradeNames} items={items} />;
}

async function Home({ schoolId }: { schoolId: string }) {
  return <LibraryHome {...readyOrMissing(await getLibraryHome({ schoolId }))} />;
}

async function Library({ school, searchParams }: Pick<CurrentSchool, "school"> & Search) {
  const { find: asked } = await searchParams;
  const find = typeof asked === "string" ? asked.trim() : "";

  return (
    <LibrarySearch find={find}>
      {find ? (
        <Found find={find} school={school} />
      ) : (
        <div className="flex flex-col gap-10">
          <Suspense fallback={<LibraryRowsSkeleton />}>
            <Home schoolId={school.id} />
          </Suspense>
          <Suspense fallback={null}>
            <TrainingRow schoolId={school.id} />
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
        <LearnLink
          className={buttonVariants({ size: "lg", variant: "outline" })}
          href={COURSES_PATH}
        >
          <PlusIcon aria-hidden="true" data-icon="inline-start" />
          {t("Add a course")}
        </LearnLink>
      }
      title={t({ description: "A school's official topics.", message: "Library" })}
    >
      <Suspense fallback={<LibraryRowsSkeleton />}>
        <SchoolOnly can={({ teaching }) => teaching === "change"} next="/library">
          {({ school }) => <Library school={school} searchParams={searchParams} />}
        </SchoolOnly>
      </Suspense>
    </SchoolRootPage>
  );
}
