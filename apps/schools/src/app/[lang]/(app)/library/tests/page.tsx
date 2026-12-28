import { LibraryRowsSkeleton } from "@/components/library/library-home";
import { LibraryListPage } from "@/components/library/library-list-page";
import { ClassTestRows } from "@/components/tests/class-test-rows";
import { NewTest } from "@/components/tests/new-test";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { OWN_TESTS_PATH } from "@/lib/school-paths";
import { getClassTests } from "@zoonk/core/schools/tests/get-test";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Tests") };
}

async function Start() {
  const answer = await getClassTests();
  return answer.status === "ready" && <NewTest classes={answer.data.classes} />;
}

async function Tests() {
  const [t, answer] = await Promise.all([getExtracted(), getClassTests()]);
  const { tests } = readyOrMissing(answer);

  return tests.length > 0 ? (
    <ClassTestRows tests={tests} />
  ) : (
    <p className="text-muted-foreground text-sm">{t("No tests yet")}</p>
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
      can={({ work }, { hasLessons }) => hasLessons && work === "change"}
      fallback={<LibraryRowsSkeleton />}
      next={OWN_TESTS_PATH}
      title={t("Tests")}
    >
      {() => <Tests />}
    </LibraryListPage>
  );
}
