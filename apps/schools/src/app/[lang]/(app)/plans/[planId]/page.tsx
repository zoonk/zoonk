import { SignInGate } from "@/components/app/sign-in-gate";
import { LibraryChildSkeleton } from "@/components/library/page-skeleton";
import { ReadyList } from "@/components/library/ready-list";
import { MadeToFit } from "@/components/plan/made-to-fit";
import { PlanScreen } from "@/components/plan/plan-screen";
import { getCurrentSchool } from "@/lib/current-school";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassPlanPath, getItemPath, getPlanPath } from "@/lib/school-paths";
import { getLibraryPage } from "@zoonk/core/schools/library/get-library";
import { getPlan } from "@zoonk/core/schools/teaching/get-plan";
import { getNextClass } from "@zoonk/core/schools/teaching/next-class";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/plans/[planId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Lesson plan") };
}

/** The lessons are written before the plan around them, so whoever waits for it can look at them already. */
async function ReadyLessons(asked: { classSubjectId: string; itemId: string; schoolId: string }) {
  const answer = await getLibraryPage(asked);

  if (answer.status !== "ready") {
    return null;
  }

  const { item, lessons, moreLessons, track } = answer.data;

  return (
    <ReadyList item={item} lessons={lessons} moreLessons={moreLessons} plan={null} track={track} />
  );
}

async function Plan({ params }: Props) {
  const [t, { planId: asked }] = await Promise.all([getExtracted(), params]);
  const sessionId = readId(asked) ?? notFound();
  const [answer, current] = await Promise.all([getPlan({ sessionId }), getCurrentSchool()]);

  if (answer.status === "signedOut") {
    return <SignInGate next={getPlanPath(sessionId)} />;
  }

  const { seen, ...page } = readyOrMissing(answer);
  const { classId, className, classSubjectId, hasLessons, school } = seen.class;

  const next = seen.isMine
    ? await getNextClass({
        classSubjectId,
        itemId: page.item.id,
        schoolId: current?.school.id ?? school.id,
        sessionId,
      })
    : null;

  const own = hasLessons
    ? {
        href: getItemPath({ itemId: page.item.id, subjectId: classSubjectId }),
        label: page.item.title,
      }
    : { href: getClassPlanPath(classId), label: className };

  const back = seen.may.read ? { href: "/plans", label: t("Plans to read") } : own;

  return (
    <PlanScreen
      back={back}
      draft={null}
      fit={
        <Suspense fallback={null}>
          <MadeToFit page={page} schoolClass={seen.class} />
        </Suspense>
      }
      key={sessionId}
      next={next}
      ready={
        hasLessons &&
        !page.content && (
          <Suspense fallback={null}>
            <ReadyLessons
              classSubjectId={classSubjectId}
              itemId={page.item.id}
              schoolId={school.id}
            />
          </Suspense>
        )
      }
      page={page}
      schoolClass={seen.class}
      seen={seen}
    />
  );
}

export default async function PlanPage(props: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={<LibraryChildSkeleton back={{ href: "/plans", label: t("Lesson plans") }} />}
    >
      <Plan {...props} />
    </Suspense>
  );
}
