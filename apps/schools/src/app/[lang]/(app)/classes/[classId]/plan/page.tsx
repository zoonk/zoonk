import { SignInGate } from "@/components/app/sign-in-gate";
import { ClassPage } from "@/components/class/class-page";
import { LibraryChildSkeleton } from "@/components/library/page-skeleton";
import { ComingRows, DiaryRows } from "@/components/plan/plan-rows";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassPlanPath } from "@/lib/school-paths";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { getPlanList } from "@zoonk/core/schools/teaching/get-plan-list";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/classes/[classId]/plan">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Class plans") };
}

async function ClassPlans({ params }: Props) {
  const [t, { classId: asked }] = await Promise.all([getExtracted(), params]);
  const classId = readId(asked) ?? notFound();
  const [seen, answer] = await Promise.all([getClass({ classId }), getPlanList({ classId })]);

  if (seen.status === "signedOut") {
    return <SignInGate next={getClassPlanPath(classId)} />;
  }

  const schoolClass = readyOrMissing(seen);

  if (!schoolClass.may.plan) {
    notFound();
  }

  const { coming, past, suggested, today } = readyOrMissing(answer);
  const hasNext = coming.length + suggested.length > 0;

  return (
    <ClassPage seen={schoolClass} tab="plan">
      {hasNext && (
        <PageSection>
          <PageSectionTitle>{t("Coming up")}</PageSectionTitle>
          <ComingRows plans={{ coming, suggested, today }} showsClass={false} />
        </PageSection>
      )}
      {past.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Taught")}</PageSectionTitle>
          <DiaryRows past={past} showsClass={false} today={today} />
        </PageSection>
      )}
      {!hasNext && past.length === 0 && (
        <p className="text-muted-foreground text-sm">
          {t("Give this class’s subjects a curriculum, and what comes next shows up here.")}
        </p>
      )}
    </ClassPage>
  );
}

export default async function ClassPlansPage(props: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <LibraryChildSkeleton
          back={{
            href: "/classes",
            label: t({
              description: "The groups of students a school teaches.",
              message: "Classes",
            }),
          }}
        />
      }
    >
      <ClassPlans {...props} />
    </Suspense>
  );
}
