import { SignInGate } from "@/components/app/sign-in-gate";
import { WaitingPage } from "@/components/app/waiting-page";
import { GradeSheet } from "@/components/marks/grade-sheet";
import { MarkedSubjects } from "@/components/marks/marked-subjects";
import { getMarkedSubjects } from "@/lib/marked-subject";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassPath, getGradesPath } from "@/lib/school-paths";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { getGrades, getSkillsToGrade } from "@zoonk/core/schools/marks/get-marks";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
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

  // The class link says which subject, so its marks don't wait for the class. Each says if they may be seen.
  const [answer, asked] = await Promise.all([
    getClass({ classId }),
    typeof query.subject === "string" ? getGrades({ classSubjectId: query.subject }) : null,
  ]);

  if (answer.status === "signedOut") {
    return <SignInGate next={getGradesPath({ classId })} />;
  }

  const seen = readyOrMissing(answer);
  const { marked, subject } = getMarkedSubjects(seen, query.subject);

  const [grades, words] = await Promise.all([
    query.subject === subject.id && asked ? asked : getGrades({ classSubjectId: subject.id }),
    getSchoolWords({ language, schoolId: seen.schoolId }),
  ]);

  const sheet = readyOrMissing(grades);
  const termKey = typeof query.term === "string" ? query.term : undefined;

  const skills =
    sheet.skillGrades.length > 0 && sheet.may.changeMarks
      ? readyOrMissing(await getSkillsToGrade({ classSubjectId: subject.id })).skills
      : [];

  return (
    <PlaceChildPage
      back={{
        href: getClassPath(classId),
        label: [
          seen.name,
          readName({ language, languages: seen.languages, name: subject.name }),
        ].join(" · "),
      }}
      title={words?.marks ?? t({ description: "The marks students got.", message: "Grades" })}
    >
      {marked.length > 1 && (
        <MarkedSubjects
          current={subject.id}
          languages={seen.languages}
          subjects={marked}
          toPath={(subjectId) => getGradesPath({ classId, subjectId, termKey })}
        />
      )}
      {words && sheet.students.length > 0 ? (
        <GradeSheet
          firstPerson={typeof query.for === "string" ? query.for : undefined}
          firstTerm={termKey}
          key={subject.id}
          packed={sheet}
          skills={skills}
          words={words}
        />
      ) : (
        <p className="text-muted-foreground text-sm">{t("No students yet")}</p>
      )}
    </PlaceChildPage>
  );
}

export default function GradesPage(props: Props) {
  return (
    <Suspense fallback={<WaitingPage from="classes" />}>
      <Grades {...props} />
    </Suspense>
  );
}
