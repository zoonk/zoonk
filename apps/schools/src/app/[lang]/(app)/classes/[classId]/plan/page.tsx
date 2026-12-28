import { SignInGate } from "@/components/app/sign-in-gate";
import { ClassPage } from "@/components/class/class-page";
import { ListCredits } from "@/components/library/official-text";
import { OwnLessonList } from "@/components/library/own-lesson-list";
import { ReadPage } from "@/components/library/page-skeleton";
import { ComingPlans, DiaryRows } from "@/components/plan/plan-rows";
import { StartOwn } from "@/components/plan/start-own";
import { YearProgress } from "@/components/plan/year-progress";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassPlanPath, getDiaryPath } from "@/lib/school-paths";
import { getBoardPhotos } from "@zoonk/core/schools/day/get-board-photos";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { getHasDiary } from "@zoonk/core/schools/diary/get-diary";
import { getLibraryHome } from "@zoonk/core/schools/library/get-library";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { addBoards, getPlanList } from "@zoonk/core/schools/teaching/get-plan-list";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PrinterIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/classes/[classId]/plan">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Lesson plans") };
}

/** What its teacher asked for by themselves, for the subjects of this class. */
async function OwnLessons({ schoolClass: { id, schoolId } }: { schoolClass: SeenClass }) {
  const [t, home] = await Promise.all([getExtracted(), getLibraryHome({ schoolId })]);

  const own =
    home.status === "ready" ? home.data.own.filter(({ track }) => track?.classId === id) : [];

  return (
    own.length > 0 && (
      <PageSection>
        <PageSectionTitle>
          {t({
            description: "[heading] The lessons a teacher asked for, on a topic or from a file.",
            message: "Written for you",
          })}
        </PageSectionTitle>
        <OwnLessonList lessons={own} />
      </PageSection>
    )
  );
}

async function ClassPlans({ params }: Props) {
  const [t, { classId: asked }] = await Promise.all([getExtracted(), params]);
  const classId = readId(asked) ?? notFound();

  const [seen, answer, boards] = await Promise.all([
    getClass({ classId }),
    getPlanList({ classId }),
    getBoardPhotos({ classId }),
  ]);

  if (seen.status === "signedOut") {
    return <SignInGate next={getClassPlanPath(classId)} />;
  }

  const schoolClass = readyOrMissing(seen);

  if (!schoolClass.may.plan) {
    notFound();
  }

  const words = await getSchoolWords({
    language: await getAppLocale(),
    schoolId: schoolClass.schoolId,
  });

  const mayPrint =
    schoolClass.may.seeMarks && schoolClass.may.seeAttendance && (await getHasDiary({ classId }));

  const plans = readyOrMissing(answer);
  const { coming, progress, suggested, today, uncharted } = plans;
  const photos = boards.status === "ready" ? boards.data.boards : [];
  const past = addBoards({ boards: photos, className: schoolClass.name, plans });

  const isEmpty =
    coming.length + suggested.length + past.length + uncharted.length + progress.length === 0;

  return (
    <ClassPage seen={schoolClass} tab="plan">
      <ComingPlans plans={{ coming, suggested, today }} showsClass={false} />
      {uncharted.length > 0 && (
        <StartOwn
          classId={classId}
          schoolId={schoolClass.schoolId}
          // Under what the other subjects do next, it says which one it's for.
          subjects={suggested.length + coming.length > 0 ? uncharted : []}
        />
      )}
      <Suspense fallback={null}>
        <OwnLessons schoolClass={schoolClass} />
      </Suspense>
      <YearProgress progress={progress} />
      {past.length > 0 && (
        <PageSection>
          <PageSectionHeader>
            <PageSectionTitle>{t("Taught")}</PageSectionTitle>
            {mayPrint && (
              <LearnLink
                className={buttonVariants({ size: "sm", variant: "outline" })}
                href={getDiaryPath({ classId })}
              >
                <PrinterIcon aria-hidden="true" data-icon="inline-start" />
                {words?.diary}
              </LearnLink>
            )}
          </PageSectionHeader>
          <DiaryRows boards={photos} past={past} showsClass={false} today={today} />
        </PageSection>
      )}
      {isEmpty && <p className="text-muted-foreground text-sm">{t("Nothing planned yet")}</p>}
      <ListCredits items={suggested.map(({ item }) => item)} />
    </ClassPage>
  );
}

export default function ClassPlansPage(props: Props) {
  return (
    <ReadPage from="classes">
      <ClassPlans {...props} />
    </ReadPage>
  );
}
