import { SignInGate } from "@/components/app/sign-in-gate";
import { WaitingPage } from "@/components/app/waiting-page";
import { Door, Doors } from "@/components/look/doors";
import { PapersScreen } from "@/components/marks/papers-screen";
import { getCurrentSchool } from "@/lib/current-school";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import {
  getAttendancePath,
  getClassKeysPath,
  getClassPath,
  getDiaryPath,
  getPapersPath,
  getReportsPath,
  getTimetablePath,
} from "@/lib/school-paths";
import { getClasses } from "@zoonk/core/schools/classes/get-classes";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { getHasDiary } from "@zoonk/core/schools/diary/get-diary";
import { getPapers } from "@zoonk/core/schools/marks/get-marks";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/classes/[classId]/papers">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Papers") };
}

async function PaperDoors({ classId }: { classId: string }) {
  const [access, current, t] = await Promise.all([
    getClass({ classId }),
    getCurrentSchool(),
    getExtracted(),
  ]);

  if (access.status === "signedOut") {
    return <SignInGate next={getPapersPath(classId)} />;
  }

  const { may, name, schoolId } = readyOrMissing(access);

  const families =
    current?.school.id === schoolId &&
    current.areas.contacts === "change" &&
    current.school.keepsRecords &&
    current.school.hasFamilies;

  const diary = may.seeMarks && may.seeAttendance && (await getHasDiary({ classId }));

  return (
    <PlaceChildPage title={t("Papers")} back={{ href: getClassPath(classId), label: name }}>
      <Doors>
        {may.seeMarks && (
          <Door
            kind="reportCard"
            title={t("Report cards")}
            open={{ href: getReportsPath({ classId }) }}
          />
        )}
        {diary && (
          <Door
            kind="classRecord"
            title={t("Class record")}
            open={{ href: getDiaryPath({ classId }) }}
          />
        )}
        {may.seeKeys && (
          <Door
            kind="loginCard"
            title={t("Login cards")}
            open={{ href: getClassKeysPath(classId) }}
          />
        )}
        {may.seeAttendance && (
          <Door
            kind="worksheet"
            title={t("Attendance")}
            open={{ href: getAttendancePath(classId) }}
          />
        )}
        {may.changeClass && (
          <Door kind="hours" title={t("Timetable")} open={{ href: getTimetablePath(classId) }} />
        )}
        {families && (
          <Door
            kind="message"
            title={t("Letters to families")}
            open={{ href: `/people/invite?class=${classId}` }}
          />
        )}
      </Doors>
    </PlaceChildPage>
  );
}

async function Papers({ params, searchParams }: Props) {
  const [language, { classId }, query] = await Promise.all([getAppLocale(), params, searchParams]);

  if (query.view !== "print" && !readId(query.for)) {
    return <PaperDoors classId={classId} />;
  }

  const answer = await getPapers({ classId });

  if (answer.status === "signedOut") {
    return <SignInGate next={getPapersPath(classId)} />;
  }

  const papers = readyOrMissing(answer);
  const { schoolId } = papers;

  const [listed, words] = await Promise.all([
    papers.mayPrintAll ? getClasses({ schoolId }) : null,
    getSchoolWords({ language, schoolId }),
  ]);

  const allClassIds =
    listed?.status === "ready" ? listed.data.classes.map(({ id }) => id) : [classId];

  const firstPersonId = readId(query.for);

  return (
    <PapersScreen
      allClassIds={allClassIds}
      firstTerm={typeof query.term === "string" ? query.term : undefined}
      firstPersonId={firstPersonId}
      key={JSON.stringify([firstPersonId, query.term])}
      papers={papers}
      words={words ?? notFound()}
    />
  );
}

export default function PapersPage(props: Props) {
  return (
    <Suspense fallback={<WaitingPage from="classes" />}>
      <Papers {...props} />
    </Suspense>
  );
}
