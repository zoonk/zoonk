import { SignInGate } from "@/components/app/sign-in-gate";
import { DaysSoFar } from "@/components/class-plan/days-so-far";
import { ReadPage } from "@/components/library/page-skeleton";
import { getClassDaysPath } from "@/lib/library-paths";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassPlanPath, getDiaryPath } from "@/lib/school-paths";
import { getBoardPhotos } from "@zoonk/core/schools/day/get-board-photos";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { getHasDiary } from "@zoonk/core/schools/diary/get-diary";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { addBoards, getPlanList } from "@zoonk/core/schools/teaching/get-plan-list";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PrinterIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";

type Props = PageProps<"/[lang]/classes/[classId]/plan/days">;

async function getTitle() {
  const t = await getExtracted();

  return t({ description: "Everything a class had so far, day by day.", message: "Days so far" });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function Days({ params, searchParams }: Props) {
  const [t, { classId: asked }, query] = await Promise.all([getExtracted(), params, searchParams]);

  const at = {
    gradeKey: typeof query.grade === "string" ? query.grade : null,
    subjectId: readId(query.subject),
  };

  const classId = readId(asked) ?? notFound();

  const [seen, answer, boards] = await Promise.all([
    getClass({ classId }),
    getPlanList({ classId }),
    getBoardPhotos({ classId }),
  ]);

  if (seen.status === "signedOut") {
    return <SignInGate next={getClassDaysPath(classId, at)} />;
  }

  const { languages, may, name, schoolId } = readyOrMissing(seen);

  if (!may.plan) {
    notFound();
  }

  const plans = readyOrMissing(answer);
  const photos = boards.status === "ready" ? boards.data.boards : [];
  const past = addBoards({ boards: photos, className: name, plans });

  const language = await getAppLocale();

  const [words, mayPrint] = await Promise.all([
    getSchoolWords({ language, schoolId }),
    may.seeMarks && may.seeAttendance ? getHasDiary({ classId }) : false,
  ]);

  return (
    <PlaceChildPage
      actions={
        mayPrint && (
          <LearnLink
            className={buttonVariants({ size: "bar", variant: "outline" })}
            href={getDiaryPath({ classId })}
          >
            <PrinterIcon aria-hidden="true" data-icon="inline-start" />
            {words?.diary}
          </LearnLink>
        )
      }
      back={{
        href: getClassPlanPath(classId, at),
        label: t({
          description: "[noun] What a class is going to be taught.",
          id: "classPlan",
          message: "Plan",
        }),
      }}
      title={await getTitle()}
    >
      <DaysSoFar boards={photos} languages={languages} past={past} today={plans.today} />
    </PlaceChildPage>
  );
}

export default function ClassDaysPage(props: Props) {
  return (
    <ReadPage from="classes">
      <Days {...props} />
    </ReadPage>
  );
}
