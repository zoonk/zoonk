import { SignInGate } from "@/components/app/sign-in-gate";
import { WaitingPage } from "@/components/app/waiting-page";
import { ClassPage } from "@/components/class/class-page";
import { SubjectTabs } from "@/components/class/subject-tabs";
import { GradeSheet } from "@/components/marks/grade-sheet";
import { getMarkedSubject } from "@/lib/marked-subject";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getGradesPath, getPapersPath } from "@/lib/school-paths";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { getGrades, getSkillsToGrade } from "@zoonk/core/schools/marks/get-marks";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { LearnLink } from "@zoonk/learn/learn-link";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PrinterIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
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

  // The class's tab says which subject, so its marks don't wait for the class. Each says if they may be seen.
  const [answer, asked] = await Promise.all([
    getClass({ classId }),
    typeof query.subject === "string" ? getGrades({ classSubjectId: query.subject }) : null,
  ]);

  if (answer.status === "signedOut") {
    return <SignInGate next={getGradesPath({ classId })} />;
  }

  const seen = readyOrMissing(answer);
  const subject = getMarkedSubject(seen, query.subject);

  const [grades, words] = await Promise.all([
    query.subject === subject.id && asked ? asked : getGrades({ classSubjectId: subject.id }),
    getSchoolWords({ language, schoolId: seen.schoolId }),
  ]);

  const sheet = readyOrMissing(grades);

  const skills =
    sheet.skillGrades.length > 0 && sheet.may.changeMarks
      ? readyOrMissing(await getSkillsToGrade({ classSubjectId: subject.id })).skills
      : [];

  return (
    <ClassPage
      action={
        sheet.papers && (
          <LearnLink
            className={buttonVariants({ size: "lg", variant: "outline" })}
            href={getPapersPath(classId)}
          >
            {sheet.papers === "print" ? (
              <>
                <PrinterIcon aria-hidden="true" data-icon="inline-start" />
                {words?.reportCard ?? t("Print")}
              </>
            ) : (
              t({
                description: "Over what a class still misses before its school year can be closed.",
                message: "Before the year closes",
              })
            )}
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
          key={subject.id}
          packed={sheet}
          skills={skills}
          words={words}
        />
      ) : (
        <p className="text-muted-foreground text-sm">{t("No students yet")}</p>
      )}
    </ClassPage>
  );
}

export default function GradesPage(props: Props) {
  return (
    <Suspense fallback={<WaitingPage from="classes" />}>
      <Grades {...props} />
    </Suspense>
  );
}
