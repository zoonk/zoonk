import { SignInGate } from "@/components/app/sign-in-gate";
import { ClassPage } from "@/components/class/class-page";
import { ListCredits } from "@/components/library/official-text";
import { ReadPage } from "@/components/library/page-skeleton";
import { ComingPlans, DiaryRows } from "@/components/plan/plan-rows";
import { canChangeRules } from "@/lib/can-open";
import { getCurrentSchool } from "@/lib/current-school";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassPlanPath, getDiaryPath } from "@/lib/school-paths";
import { getBoardPhotos } from "@zoonk/core/schools/day/get-board-photos";
import { getClass } from "@zoonk/core/schools/day/get-day";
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

type Props = PageProps<"/[lang]/classes/[classId]/plan">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Lesson plans") };
}

async function ClassPlans({ params }: Props) {
  const [t, { classId: asked }] = await Promise.all([getExtracted(), params]);
  const classId = readId(asked) ?? notFound();

  const [seen, answer, boards, current] = await Promise.all([
    getClass({ classId }),
    getPlanList({ classId }),
    getBoardPhotos({ classId }),
    getCurrentSchool(),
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

  const mayPrint = schoolClass.may.seeMarks && schoolClass.may.seeAttendance;
  const { coming, past: diary, suggested, today } = readyOrMissing(answer);
  const photos = boards.status === "ready" ? boards.data.boards : [];

  const past = addBoards({
    boards: photos,
    className: schoolClass.name,
    plans: { coming, past: diary },
  });

  const isEmpty = coming.length + suggested.length + past.length === 0;

  return (
    <ClassPage seen={schoolClass} tab="plan">
      <ComingPlans plans={{ coming, suggested, today }} showsClass={false} />
      {(past.length > 0 || mayPrint) && (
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
          {past.length > 0 && (
            <DiaryRows boards={photos} past={past} showsClass={false} today={today} />
          )}
        </PageSection>
      )}
      {isEmpty && schoolClass.hasFamilies && (
        <div className="flex flex-col items-start gap-4">
          <p className="text-muted-foreground text-sm">
            {t("Give this class’s subjects a curriculum, and what comes next shows up here.")}
          </p>
          {current && canChangeRules(current.areas) && (
            <LearnLink
              className={buttonVariants({ variant: "outline" })}
              href="/settings/grading/curriculum"
            >
              {t({
                description: "Opens the page where a school picks the curriculum of its subjects.",
                message: "Pick a curriculum",
              })}
            </LearnLink>
          )}
        </div>
      )}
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
