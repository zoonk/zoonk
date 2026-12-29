import { SchoolOnly } from "@/components/app/school-only";
import { LibraryRowsSkeleton } from "@/components/library/library-home";
import { ListCredits } from "@/components/library/official-text";
import { ComingPlans, DiaryRows } from "@/components/plan/plan-rows";
import { PlansToRead } from "@/components/plan/plans-to-read";
import { StartOwn } from "@/components/plan/start-own";
import { canKeepClasses, canUseLibrary } from "@/lib/can-open";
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
  return { title: t("Lesson plans") };
}

async function Plans({ readsFor, schoolId }: { readsFor: string | null; schoolId: string }) {
  const [t, answer, toRead] = await Promise.all([
    getExtracted(),
    getPlanList({}),
    readsFor ? getPlansToRead({ schoolId: readsFor }) : null,
  ]);

  const { coming, past, schools, suggested, today, uncharted } = readyOrMissing(answer);
  const several = schools.length > 1 ? schools : [];
  const waiting = toRead?.status === "ready" ? toRead.data : [];

  const isEmpty = coming.length + past.length + suggested.length + waiting.length === 0;

  if (isEmpty && uncharted.length > 0) {
    return <StartOwn schoolId={schoolId} />;
  }

  if (isEmpty) {
    return <p className="text-muted-foreground text-sm">{t("Nothing planned yet")}</p>;
  }

  return (
    <div className="flex flex-col gap-10">
      {waiting.length > 0 && <PlansToRead plans={waiting} today={today} />}
      <ComingPlans plans={{ coming, suggested, today }} schools={several} showsClass />
      {past.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Taught")}</PageSectionTitle>
          <DiaryRows past={past.slice(0, MOST_PAST)} schools={several} showsClass today={today} />
        </PageSection>
      )}
      <ListCredits items={suggested.map(({ item }) => item)} />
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
      title={t("Lesson plans")}
    >
      <Suspense fallback={<LibraryRowsSkeleton />}>
        <SchoolOnly can={canUseLibrary} next="/plans">
          {({ areas, school }) => (
            <Plans readsFor={canKeepClasses(areas) ? school.id : null} schoolId={school.id} />
          )}
        </SchoolOnly>
      </Suspense>
    </PlaceChildPage>
  );
}
