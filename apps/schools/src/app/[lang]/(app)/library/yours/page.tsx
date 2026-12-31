import { LibraryListPage } from "@/components/library/library-list-page";
import { OwnLibrary } from "@/components/library/own-library";
import { CardsSkeleton } from "@/components/library/page-skeleton";
import { NewTest } from "@/components/tests/new-test";
import { canUseLibrary } from "@/lib/can-open";
import { OWN_LIBRARY_PATH } from "@/lib/library-paths";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getLibraryHome } from "@zoonk/core/schools/library/get-library";
import { getPlanList } from "@zoonk/core/schools/teaching/get-plan-list";
import { getClassTests } from "@zoonk/core/schools/tests/get-test";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

async function getTitle() {
  const t = await getExtracted();
  return t({ description: "What a teacher planned or made.", message: "Yours" });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function StartTest() {
  const answer = await getClassTests();

  return (
    answer.status === "ready" &&
    answer.data.classes.length > 0 && <NewTest classes={answer.data.classes} />
  );
}

async function Own({ givesTests, schoolId }: { givesTests: boolean; schoolId: string }) {
  const [plans, home, tests] = await Promise.all([
    getPlanList({}),
    getLibraryHome({ schoolId }),
    givesTests ? getClassTests() : null,
  ]);

  return (
    <OwnLibrary
      lessons={readyOrMissing(home).own}
      plans={readyOrMissing(plans)}
      tests={tests?.status === "ready" ? tests.data.tests : []}
    />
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
      {({ areas, school }) => <Own givesTests={areas.work === "change"} schoolId={school.id} />}
    </LibraryListPage>
  );
}
