import { SignInGate } from "@/components/app/sign-in-gate";
import { WaitingPage } from "@/components/app/waiting-page";
import { MarkedSubjects } from "@/components/marks/marked-subjects";
import { ReportCards } from "@/components/marks/report-cards";
import { ReportsScreen } from "@/components/marks/reports-screen";
import { getMarkedSubjects } from "@/lib/marked-subject";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getReportsPath } from "@/lib/school-paths";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { getGrades, getReports } from "@zoonk/core/schools/marks/get-marks";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/classes/[classId]/reports">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return { title: t("Report cards") };
}

async function Reports({ params, searchParams }: Props) {
  const [language, { classId }, query] = await Promise.all([getAppLocale(), params, searchParams]);
  const answer = await getClass({ classId });

  if (answer.status === "signedOut") {
    return <SignInGate next={getReportsPath({ classId })} />;
  }

  const seen = readyOrMissing(answer);
  const { marked, subject } = getMarkedSubjects(seen, query.subject);

  const termKey = typeof query.term === "string" ? query.term : undefined;

  if (query.show !== "comments") {
    const [grades, words] = await Promise.all([
      getGrades({ classSubjectId: subject.id }),
      getSchoolWords({ language, schoolId: seen.schoolId }),
    ]);

    return (
      <ReportCards
        key={JSON.stringify([subject.id, termKey])}
        packed={readyOrMissing(grades)}
        termKey={termKey}
        words={words ?? notFound()}
      >
        {marked.length > 1 && (
          <MarkedSubjects
            current={subject.id}
            languages={seen.languages}
            subjects={marked}
            toPath={(subjectId) => getReportsPath({ classId, subjectId, termKey })}
          />
        )}
      </ReportCards>
    );
  }

  const reports = readyOrMissing(
    await getReports({ classSubjectId: subject.id, termKey: termKey ?? null }),
  );

  const name = (localized: typeof reports.termName) =>
    readName({ language, languages: reports.languages, name: localized });

  return (
    <ReportsScreen
      first={readId(query.for) ?? "all"}
      key={JSON.stringify([subject.id, reports.termKey, query.for])}
      reports={reports}
      title={
        marked.length > 1 ? (
          <>
            {name(reports.subjectName)}{" "}
            <span className="text-muted-foreground inline-block">{name(reports.termName)}</span>
          </>
        ) : (
          name(reports.termName)
        )
      }
    />
  );
}

export default function ReportsPage(props: Props) {
  return (
    <Suspense fallback={<WaitingPage from="classes" />}>
      <Reports {...props} />
    </Suspense>
  );
}
