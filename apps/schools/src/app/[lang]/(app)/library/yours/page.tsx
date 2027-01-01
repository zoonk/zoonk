import { LibraryListPage } from "@/components/library/library-list-page";
import { OwnLibrary, isOwnLibraryEmpty } from "@/components/library/own-library";
import { CardsSkeleton } from "@/components/library/page-skeleton";
import { getKindPicture } from "@/components/look/kind-stickers";
import { SchoolCover } from "@/components/look/school-cover";
import { NewTest } from "@/components/tests/new-test";
import { canUseLibrary } from "@/lib/can-open";
import { type CurrentSchool, getCurrentSchool } from "@/lib/current-school";
import { OWN_LIBRARY_PATH } from "@/lib/library-paths";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getLibraryHome } from "@zoonk/core/schools/library/get-library";
import { getPlanList } from "@zoonk/core/schools/teaching/get-plan-list";
import { getClassTests } from "@zoonk/core/schools/tests/get-test";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

async function getTitle() {
  const t = await getExtracted();

  return t({
    description: "[teacher-made] What a teacher planned or made.",
    id: "teacherMade",
    message: "Yours",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

/** Everything of theirs at the school on screen, and the classes a test could be for. */
async function readOwn({ areas, school }: CurrentSchool) {
  const [plans, home, tests] = await Promise.all([
    getPlanList({}),
    getLibraryHome({ schoolId: school.id }),
    areas.work === "change" ? getClassTests() : null,
  ]);

  const own = {
    lessons: readyOrMissing(home).own,
    plans: readyOrMissing(plans),
    tests: tests?.status === "ready" ? tests.data.tests : [],
  };

  return {
    classes: tests?.status === "ready" ? tests.data.classes : [],
    isEmpty: isOwnLibraryEmpty(own),
    own,
  };
}

async function StartTest() {
  const current = await getCurrentSchool();

  if (!current || !canUseLibrary(current.areas, current.school)) {
    return null;
  }

  const { classes, isEmpty } = await readOwn(current);
  return !isEmpty && classes.length > 0 && <NewTest classes={classes} />;
}

async function Own(current: CurrentSchool) {
  const [t, { classes, isEmpty, own }] = await Promise.all([getExtracted(), readOwn(current)]);

  return isEmpty ? (
    <CoverShelf>
      <SchoolCover
        actions={classes.length > 0 && <NewTest classes={classes} variant="default" />}
        picture={getKindPicture("plan")}
        title={t({
          description: "Where a teacher's own plans, tests and lessons are, before the first one.",
          message: "Your plans and tests show up here",
        })}
      />
    </CoverShelf>
  ) : (
    <OwnLibrary {...own} />
  );
}

export default async function OwnLibraryPage() {
  return (
    <LibraryListPage
      action={
        <Suspense fallback={null}>
          <StartTest />
        </Suspense>
      }
      can={canUseLibrary}
      fallback={<CardsSkeleton />}
      next={OWN_LIBRARY_PATH}
      title={await getTitle()}
    >
      {(current) => <Own {...current} />}
    </LibraryListPage>
  );
}
