import { SchoolOnly } from "@/components/app/school-only";
import { LibraryRowsSkeleton } from "@/components/library/library-home";
import { OwnTestLinks } from "@/components/tests/own-test-rows";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { OWN_TESTS_PATH } from "@/lib/school-paths";
import { getOwnTests } from "@zoonk/core/schools/tests/get-test";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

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
    <PlaceChildPage
      back={{
        href: "/library",
        label: t({ description: "A school's official topics.", message: "Library" }),
      }}
      title={t("Tests")}
    >
      <Suspense fallback={<LibraryRowsSkeleton />}>
        <SchoolOnly can={({ work }) => work === "change"} next={OWN_TESTS_PATH}>
          {() => <OwnTests />}
        </SchoolOnly>
      </Suspense>
    </PlaceChildPage>
  );
}
