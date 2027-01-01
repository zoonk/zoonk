import { SignInGate } from "@/components/app/sign-in-gate";
import { ClassPlanMenu } from "@/components/class-plan/class-plan-menu";
import { ClassYear } from "@/components/class-plan/class-year";
import { NextCover } from "@/components/class-plan/next-cover";
import { NothingPlanned } from "@/components/class-plan/nothing-planned";
import { PickCurriculum } from "@/components/class-plan/pick-curriculum";
import { isSameTrack, pickTrack } from "@/components/class-plan/pick-subject";
import { PlanSubjects } from "@/components/class-plan/plan-subjects";
import { PlannedCards } from "@/components/class-plan/planned-cards";
import { OwnLessons } from "@/components/library/own-lessons";
import { ReadPage } from "@/components/library/page-skeleton";
import { readClassPlan } from "@/lib/read-class-plan";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassPath, getClassPlanPath } from "@/lib/school-paths";
import { getLibraryHome } from "@zoonk/core/schools/library/get-library";
import { readName } from "@zoonk/core/schools/places/read-name";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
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
  isMain,
  schoolId,
  subjectId,
}: {
  hasLessons: boolean;
  /** No cover is over it. */
  isMain: boolean;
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
        <PickCurriculum isMain={isMain} schoolId={schoolId} />
      </Suspense>
    </>
  );
}

async function ClassPlan(props: Props) {
  const [t, { classId, language, planned, query, seen }] = await Promise.all([
    getExtracted(),
    readClassPlan(props),
  ]);

  const gradeKey = typeof query.grade === "string" ? query.grade : null;
  const subjectId = readId(query.subject);
  if (seen.status === "signedOut") {
    return <SignInGate next={getClassPlanPath(classId, { gradeKey, subjectId })} />;
  }

  const { hasLessons, languages, may, name, schoolId, taught } = readyOrMissing(seen);

  if (!may.plan) {
    notFound();
  }

  const plans = readyOrMissing(planned);
  const track = pickTrack({ gradeKey, plans, subjectId });
  const at = {
    gradeKey: track?.isOneOfSeveral ? track.gradeKey : null,
    subjectId: track?.classSubjectId ?? subjectId,
  };

  const ofTrack = <Item extends { track: Parameters<typeof isSameTrack>[0] }>(
    list: readonly Item[],
  ) => list.filter((one) => track && isSameTrack(one.track, track));

  const [next = null] = ofTrack(plans.suggested);
  const [free] = ofTrack(plans.free);
  const [year] = ofTrack(plans.year);
  const coming = ofTrack(plans.coming);
  // Whoever looks after the class and doesn't teach it has nothing to plan.
  const isTheirs = taught.some(({ id, isMine }) => isMine && id === track?.classSubjectId);
  // With no hours and no curriculum there's still a class to give, on its next school day.
  const isUncharted = plans.uncharted.some((one) => track && isSameTrack(one, track));
  const hasCover = isTheirs && (next !== null || free !== undefined || isUncharted);

  return (
    <PlaceChildPage
      actions={<ClassPlanMenu classId={classId} {...at} />}
      back={{ href: getClassPath(classId, at.subjectId, at.gradeKey), label: name }}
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
      {track && hasCover && (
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
          isMain={!hasCover}
          schoolId={schoolId}
          subjectId={track.classSubjectId}
        />
      )}
      {!track && (
        <NothingPlanned href={getClassPath(classId, at.subjectId, at.gradeKey)}>
          {t({ description: "[button] Opens the class's own page.", message: "Open the class" })}
        </NothingPlanned>
      )}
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
