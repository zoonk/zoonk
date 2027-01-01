import { SignInGate } from "@/components/app/sign-in-gate";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LearningNow } from "./learning-now";
import { readPlacement, readWeeks } from "./read-language";
import { Roster } from "./roster";

type Path = { classSubjectId: string; personId?: string };

type PageProps = { params: Promise<Path>; searchParams: Promise<{ week?: string }> };

export async function generateMetadata() {
  const t = await getExtracted();
  return { title: t("Minutes a week") };
}

export function LanguagePages(props: PageProps) {
  return (
    <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
      <LanguageWeek {...props} />
    </Suspense>
  );
}

async function LanguageWeek({ params, searchParams }: PageProps) {
  const [{ classSubjectId, personId }, { week }] = await Promise.all([params, searchParams]);

  if (!isUuid(classSubjectId) || (personId && !isUuid(personId))) {
    notFound();
  }

  const answer = await readWeeks(classSubjectId);
  const path = `/classes/language/${classSubjectId}`;

  if (answer.status === "signedOut") {
    return <SignInGate next={path} />;
  }

  const report = readyOrMissing(answer);
  const index = week ? report.weeks.findIndex((one) => one.from === week) : 0;
  const selected = report.weeks[index];

  if (!selected) {
    notFound();
  }

  if (!personId) {
    const { name } = readyOrMissing(await getClass({ classId: report.classId }));

    return (
      <Roster className={name} report={report} classSubjectId={classSubjectId} index={index} />
    );
  }

  const student = selected.students.find((one) => one.personId === personId);

  if (!student) {
    notFound();
  }

  const place = await readPlacement(classSubjectId, report.courseId, personId);

  return (
    <LearningNow
      classSubjectId={classSubjectId}
      courseId={report.courseId}
      student={student}
      from={index ? selected.from : undefined}
      place={place.status === "ready" ? place.data : null}
      canTeach={report.canTeach}
    />
  );
}
