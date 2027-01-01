import { SignInGate } from "@/components/app/sign-in-gate";
import { WaitingPage } from "@/components/app/waiting-page";
import { ClassReportView } from "@/components/results/class-report-view";
import { DownloadReport } from "@/components/results/download-report";
import { getClassReportPath } from "@/lib/class-paths";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassPath } from "@/lib/school-paths";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { getClassReport } from "@zoonk/core/schools/results/get-results";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/classes/[classId]/report">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "[noun] One page about what a class did in a term and what it knows.",
      message: "Report",
    }),
  };
}

async function Report({ params, searchParams }: Props) {
  const [t, language, { classId }, query] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    params,
    searchParams,
  ]);

  const asked = {
    classId: isUuid(classId) ? classId : notFound(),
    subjectId: readId(query.subject) ?? null,
    termKey: typeof query.term === "string" ? query.term : null,
  };

  const [answer, seen] = await Promise.all([getClassReport(asked), getClass({ classId })]);

  if (answer.status === "signedOut") {
    return <SignInGate next={getClassReportPath(classId, asked)} />;
  }

  const report = readyOrMissing(answer) ?? notFound();
  const { may, schoolId } = readyOrMissing(seen);
  const words = await getSchoolWords({ language, schoolId });
  const { className, pieces, subjectId, termKey } = report;

  return (
    <PlaceChildPage
      actions={
        may.giveWork &&
        pieces.length > 0 && <DownloadReport asked={{ classId, subjectId, termKey }} />
      }
      back={{ href: getClassPath(classId), label: className }}
      title={t({
        description: "[noun] One page about what a class did in a term and what it knows.",
        message: "Report",
      })}
    >
      <ClassReportView classId={classId} report={report} termLabel={words?.term ?? ""} />
    </PlaceChildPage>
  );
}

export default function ClassReportPage(props: Props) {
  return (
    <Suspense fallback={<WaitingPage from="classes" />}>
      <Report {...props} />
    </Suspense>
  );
}
