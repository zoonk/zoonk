import { SignInGate } from "@/components/app/sign-in-gate";
import { ClassPage } from "@/components/class/class-page";
import { SubjectTabs } from "@/components/class/subject-tabs";
import { GradeSheet } from "@/components/marks/grade-sheet";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getGradesPath, getPapersPath } from "@/lib/school-paths";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { getGrades, getSkillsToGrade } from "@zoonk/core/schools/marks/get-marks";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PrinterIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/classes/[classId]/grades">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "The marks students got.", message: "Grades" }) };
}

async function Grades({ params, searchParams }: Props) {
  const [t, language, { classId }, query] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    params,
    searchParams,
  ]);

  const answer = await getClass({ classId });

  if (answer.status === "signedOut") {
    return <SignInGate next={getGradesPath({ classId })} />;
  }

  const seen = readyOrMissing(answer);
  const subject = seen.subjects.find(({ id }) => id === query.subject) ?? seen.subjects[0];

  if (!seen.may.seeMarks || !subject) {
    notFound();
  }

  const [grades, words] = await Promise.all([
    getGrades({ classSubjectId: subject.id }),
    getSchoolWords({ language, schoolId: seen.schoolId }),
  ]);

  const sheet = readyOrMissing(grades);

  const skills =
    sheet.skillGrades.length > 0 && sheet.may.changeMarks
      ? readyOrMissing(await getSkillsToGrade({ classSubjectId: subject.id })).skills
      : [];

  return (
    <ClassPage
      readout={
        seen.may.seePapers && (
          <LearnLink
            className={buttonVariants({ size: "lg", variant: "outline" })}
            href={getPapersPath(classId)}
          >
            <PrinterIcon aria-hidden="true" data-icon="inline-start" />
            {words?.reportCard ?? t("Print")}
          </LearnLink>
        )
      }
      seen={seen}
      tab="grades"
    >
      {seen.subjects.length > 1 && (
        <SubjectTabs
          current={subject.id}
          languages={seen.languages}
          subjects={seen.subjects}
          toPath={(subjectId) => getGradesPath({ classId, subjectId })}
        />
      )}
      {words && sheet.students.length > 0 ? (
        <GradeSheet
          firstTerm={typeof query.term === "string" ? query.term : undefined}
          grades={sheet}
          key={subject.id}
          skills={skills}
          words={words}
        />
      ) : (
        <p className="text-muted-foreground text-sm">{t("No students yet")}</p>
      )}
    </ClassPage>
  );
}

export default async function GradesPage(props: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <PlaceChildPage
          back={{
            href: "/classes",
            label: t({
              description: "The groups of students a school teaches.",
              message: "Classes",
            }),
          }}
          title={<PendingTitle />}
        >
          <ListSkeleton />
        </PlaceChildPage>
      }
    >
      <Grades {...props} />
    </Suspense>
  );
}
