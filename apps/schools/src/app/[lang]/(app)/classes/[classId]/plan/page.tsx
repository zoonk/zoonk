import { SignInGate } from "@/components/app/sign-in-gate";
import { ClassPlanMenu } from "@/components/class-plan/class-plan-menu";
import { ClassYear } from "@/components/class-plan/class-year";
import { NextCover } from "@/components/class-plan/next-cover";
import { PickCurriculum } from "@/components/class-plan/pick-curriculum";
import { isSameTrack, pickTrack } from "@/components/class-plan/pick-subject";
import { PlanSubjects } from "@/components/class-plan/plan-subjects";
import { PlannedCards } from "@/components/class-plan/planned-cards";
import { OwnLessons } from "@/components/library/own-lessons";
import { ReadPage } from "@/components/library/page-skeleton";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassPath, getClassPlanPath } from "@/lib/school-paths";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { getLibraryHome } from "@zoonk/core/schools/library/get-library";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getPlanList } from "@zoonk/core/schools/teaching/get-plan-list";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/classes/[classId]/plan">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "[noun] What a class is going to be taught.",
      id: "classPlan",
      message: "Plan",
    }),
  };
}

/** Lessons made from what the teacher typed or brought, for one of the class's subjects. */
async function Own({ schoolId, subjectId }: { schoolId: string; subjectId: string }) {
  const [t, home] = await Promise.all([getExtracted(), getLibraryHome({ schoolId })]);

  const own =
    home.status === "ready"
      ? home.data.own.filter(({ track }) => track?.classSubjectId === subjectId)
      : [];

  return (
    own.length > 0 && (
      <PageSection>
        <PageSectionTitle>
          {t({ description: "What a teacher planned or made.", message: "Yours" })}
        </PageSectionTitle>
        <OwnLessons lessons={own} />
      </PageSection>
    )
  );
}

/** A subject that follows no curriculum has its teacher's own lessons, and the way to one for whoever may pick it. */
function WithNoCurriculum({
  hasLessons,
  schoolId,
  subjectId,
}: {
  hasLessons: boolean;
  schoolId: string;
  subjectId: string;
}) {
  return (
    <>
      {hasLessons && (
        <Suspense fallback={null}>
          <Own schoolId={schoolId} subjectId={subjectId} />
        </Suspense>
      )}
      <Suspense fallback={null}>
        <PickCurriculum schoolId={schoolId} />
      </Suspense>
    </>
  );
}

async function ClassPlan({ params, searchParams }: Props) {
  const [t, { classId: asked }, query, language] = await Promise.all([
    getExtracted(),
    params,
    searchParams,
    getAppLocale(),
  ]);

  const classId = readId(asked) ?? notFound();
  const [seen, answer] = await Promise.all([getClass({ classId }), getPlanList({ classId })]);

  if (seen.status === "signedOut") {
    return <SignInGate next={getClassPlanPath(classId)} />;
  }

  const { hasLessons, languages, may, name, schoolId, taught } = readyOrMissing(seen);

  if (!may.plan) {
    notFound();
  }

  const plans = readyOrMissing(answer);
  const gradeKey = typeof query.grade === "string" ? query.grade : null;
  const track = pickTrack({ gradeKey, plans, subjectId: readId(query.subject) });

  const ofTrack = <Item extends { track: Parameters<typeof isSameTrack>[0] }>(
    list: readonly Item[],
  ) => list.filter((one) => track && isSameTrack(one.track, track));

  const [next = null] = ofTrack(plans.suggested);
  const [free] = ofTrack(plans.free);
  const [year] = ofTrack(plans.year);
  const coming = ofTrack(plans.coming);
  // Whoever looks after the class and doesn't teach it has nothing to plan.
  const isTheirs = taught.some(({ id, isMine }) => isMine && id === track?.classSubjectId);

  return (
    <PlaceChildPage
      actions={<ClassPlanMenu classId={classId} />}
      back={{ href: getClassPath(classId), label: name }}
      title={t({
        description: "[noun] What a class is going to be taught.",
        id: "classPlan",
        message: "Plan",
      })}
    >
      {track && (
        <PlanSubjects
          classId={classId}
          current={track}
          gradeNames={Object.fromEntries(
            plans.gradeNames.map(({ key, name: grade }) => [
              key,
              readName({ language, languages, name: grade }),
            ]),
          )}
          languages={languages}
          plans={plans}
        />
      )}
      {track && isTheirs && (next ?? free) && (
        <NextCover
          hasLessons={hasLessons}
          languages={languages}
          next={next}
          time={next?.time ?? free?.time ?? null}
          today={plans.today}
          track={track}
        />
      )}
      {coming.length > 0 && (
        <PageSection>
          <PageSectionTitle>
            {t({ description: "Over the classes a teacher has planned.", message: "Planned" })}
          </PageSectionTitle>
          <PlannedCards plans={coming} today={plans.today} />
        </PageSection>
      )}
      {year && <ClassYear hasLessons={hasLessons} languages={languages} year={year} />}
      {track && !year && (
        <WithNoCurriculum
          hasLessons={hasLessons}
          schoolId={schoolId}
          subjectId={track.classSubjectId}
        />
      )}
      {!track && <p className="text-muted-foreground text-base">{t("Nothing planned yet")}</p>}
    </PlaceChildPage>
  );
}

export default function ClassPlanPage(props: Props) {
  return (
    <ReadPage from="classes">
      <ClassPlan {...props} />
    </ReadPage>
  );
}
