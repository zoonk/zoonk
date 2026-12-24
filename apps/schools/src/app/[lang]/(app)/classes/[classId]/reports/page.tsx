import { SignInGate } from "@/components/app/sign-in-gate";
import { ReportsScreen } from "@/components/marks/reports-screen";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getReportsPath } from "@/lib/school-paths";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { getReports } from "@zoonk/core/schools/marks/get-marks";
import { readName } from "@zoonk/core/schools/places/read-name";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/classes/[classId]/reports">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({ description: "What a teacher writes in each report.", message: "Comments" }),
  };
}

async function Reports({ params, searchParams }: Props) {
  const [language, { classId }, query] = await Promise.all([getAppLocale(), params, searchParams]);
  const answer = await getClass({ classId });

  if (answer.status === "signedOut") {
    return <SignInGate next={getReportsPath({ classId })} />;
  }

  const seen = readyOrMissing(answer);
  const subject = seen.subjects.find(({ id }) => id === query.subject) ?? seen.subjects[0];

  if (!seen.may.seeMarks || !subject) {
    notFound();
  }

  const reports = readyOrMissing(
    await getReports({
      classSubjectId: subject.id,
      termKey: typeof query.term === "string" ? query.term : null,
    }),
  );

  const name = (localized: typeof reports.termName) =>
    readName({ language, languages: reports.languages, name: localized });

  return (
    <ReportsScreen
      key={`${subject.id}:${reports.termKey}`}
      reports={reports}
      title={
        seen.subjects.length > 1 ? (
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

export default async function ReportsPage(props: Props) {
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
      <Reports {...props} />
    </Suspense>
  );
}
