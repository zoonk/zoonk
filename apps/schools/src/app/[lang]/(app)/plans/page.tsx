import { SchoolOnly } from "@/components/app/school-only";
import { LibraryRowsSkeleton } from "@/components/library/library-home";
import { ComingRows, DiaryRows } from "@/components/plan/plan-rows";
import { PlansToRead } from "@/components/plan/plans-to-read";
import { canKeepClasses } from "@/lib/can-open";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getPlanList } from "@zoonk/core/schools/teaching/get-plan-list";
import { getPlansToRead } from "@zoonk/core/schools/teaching/get-plans-to-read";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

const MOST_PAST = 60;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Class plans") };
}

async function Plans({ readsFor }: { readsFor: string | null }) {
  const [t, answer, toRead] = await Promise.all([
    getExtracted(),
    getPlanList({}),
    readsFor ? getPlansToRead({ schoolId: readsFor }) : null,
  ]);

  const { coming, past, suggested, today } = readyOrMissing(answer);
  const waiting = toRead?.status === "ready" ? toRead.data : [];

  if (coming.length + past.length + waiting.length === 0) {
    return <p className="text-muted-foreground text-sm">{t("Nothing planned yet")}</p>;
  }

  return (
    <div className="flex flex-col gap-10">
      {waiting.length > 0 && <PlansToRead plans={waiting} today={today} />}
      {coming.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Coming up")}</PageSectionTitle>
          <ComingRows plans={{ coming, suggested, today }} showsClass />
        </PageSection>
      )}
      {past.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Taught")}</PageSectionTitle>
          <DiaryRows past={past.slice(0, MOST_PAST)} showsClass today={today} />
        </PageSection>
      )}
    </div>
  );
}

export default async function PlansPage() {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={{
        href: "/library",
        label: t({ description: "A school's official topics.", message: "Library" }),
      }}
      title={t("Class plans")}
    >
      <Suspense fallback={<LibraryRowsSkeleton />}>
        <SchoolOnly can={({ teaching }) => teaching === "change"} next="/plans">
          {({ areas, school }) => <Plans readsFor={canKeepClasses(areas) ? school.id : null} />}
        </SchoolOnly>
      </Suspense>
    </PlaceChildPage>
  );
}
