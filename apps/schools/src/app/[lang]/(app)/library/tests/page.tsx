import { LibraryListPage } from "@/components/library/library-list-page";
import { CardsSkeleton } from "@/components/library/page-skeleton";
import { getKindPicture } from "@/components/look/kind-stickers";
import { SchoolCover } from "@/components/look/school-cover";
import { ClassTestRows } from "@/components/tests/class-test-rows";
import { NewTest } from "@/components/tests/new-test";
import { OWN_LIBRARY_PATH } from "@/lib/library-paths";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { OWN_TESTS_PATH } from "@/lib/school-paths";
import { getClassTests } from "@zoonk/core/schools/tests/get-test";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Tests") };
}

async function Start() {
  const answer = await getClassTests();
  // With no test yet, starting one is the page.
  return (
    answer.status === "ready" &&
    answer.data.tests.length > 0 && <NewTest classes={answer.data.classes} />
  );
}

async function Tests() {
  const [t, answer] = await Promise.all([getExtracted(), getClassTests()]);
  const { classes, tests } = readyOrMissing(answer);

  return tests.length > 0 ? (
    <CoverShelf>
      <ClassTestRows tests={tests} />
    </CoverShelf>
  ) : (
    <CoverShelf>
      <SchoolCover
        actions={classes.length > 0 && <NewTest classes={classes} variant="default" />}
        picture={getKindPicture("test")}
        title={t("No tests yet")}
      />
    </CoverShelf>
  );
}

export default async function TestsPage() {
  const t = await getExtracted();

  return (
    <LibraryListPage
      action={
        <Suspense fallback={null}>
          <Start />
        </Suspense>
      }
      back={{
        href: OWN_LIBRARY_PATH,
        label: t({
          description: "[teacher-made] What a teacher planned or made.",
          id: "teacherMade",
          message: "Yours",
        }),
      }}
      can={({ work }, { hasLessons }) => hasLessons && work === "change"}
      fallback={<CardsSkeleton />}
      next={OWN_TESTS_PATH}
      title={t("Tests")}
    >
      {() => <Tests />}
    </LibraryListPage>
  );
}
