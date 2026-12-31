import { ChildPageFrame, type OwnChild } from "@/components/family/child-page";
import { ChildReport, HearReport } from "@/components/family/child-report";
import { ShownPage } from "@/components/family/shown-page";
import { DaysMissed } from "@/components/student/days-missed";
import { NoteRows } from "@/components/student/student-notes";
import { getChildBack } from "@/lib/child-back";
import { getReportPath } from "@/lib/family-paths";
import { getStudentDays } from "@zoonk/core/schools/attendance/get-attendance";
import { getReport } from "@zoonk/core/schools/families/get-family";
import { getNotes } from "@zoonk/core/schools/notes/get-notes";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/children/[personId]/report">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "A family's page about one child.", message: "Your child" }) };
}

/** Grades once they're shared, and from the first day what teachers wrote and the days at school. */
async function Report({ child: { id, name, schoolId } }: Pick<OwnChild, "child">) {
  const [t, language, answer, notes, days, back] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getReport({ personId: id }),
    getNotes({ personId: id }),
    getStudentDays({ personId: id }),
    getChildBack(id),
  ]);

  const report = answer.status === "ready" ? answer.data : null;
  const counted = days.status === "ready" ? days.data.days : [];
  const isTaken = counted.some(({ state }) => state !== "ahead" && state !== "notTaken");

  return (
    <PlaceChildPage
      action={report && <HearReport report={report} />}
      back={back}
      className="gap-8"
      measure="column"
      title={t({
        description: "The title of a family's page with how their child is doing at school.",
        message: "How {name} is doing",
        values: { name },
      })}
    >
      <ChildReport
        days={
          isTaken && (
            <DaysMissed
              days={counted.flatMap(({ date, state }) =>
                state === "away" || state === "late" ? [{ date, state }] : [],
              )}
            />
          )
        }
        name={name}
        notes={
          notes.status === "ready" &&
          notes.data.notes.length > 0 && (
            <NoteRows notes={notes.data.notes} today={notes.data.today} />
          )
        }
        personId={id}
        report={report}
        wordsHere={await getSchoolWords({ language, schoolId })}
      />
      <ShownPage personId={id} />
    </PlaceChildPage>
  );
}

export default function ReportPage({ params }: Props) {
  return (
    <ChildPageFrame
      renderPage={({ child }) => <Report child={child} />}
      params={params}
      toPath={getReportPath}
    />
  );
}
