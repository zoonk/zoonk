import { LibraryRowsSkeleton } from "@/components/library/library-home";
import { LibraryListPage } from "@/components/library/library-list-page";
import { OwnTestLinks } from "@/components/tests/own-test-rows";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { OWN_TESTS_PATH } from "@/lib/school-paths";
import { getOwnTests } from "@zoonk/core/schools/tests/get-test";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Tests") };
}

async function OwnTests() {
  const [t, answer] = await Promise.all([getExtracted(), getOwnTests()]);
  const { tests } = readyOrMissing(answer);

  return tests.length > 0 ? (
    <OwnTestLinks tests={tests} />
  ) : (
    <p className="text-muted-foreground text-sm">{t("Nothing given yet")}</p>
  );
}

export default async function OwnTestsPage() {
  const t = await getExtracted();

  return (
    <LibraryListPage
      can={({ work }, { hasLessons }) => hasLessons && work === "change"}
      fallback={<LibraryRowsSkeleton />}
      next={OWN_TESTS_PATH}
      title={t("Tests")}
    >
      {() => <OwnTests />}
    </LibraryListPage>
  );
}
