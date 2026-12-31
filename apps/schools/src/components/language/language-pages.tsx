import { SignInGate } from "@/components/app/sign-in-gate";
import { SchoolCover } from "@/components/look/school-cover";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassPath } from "@/lib/school-paths";
import { askSchoolNow } from "@zoonk/core/schools/access/run-school-capability";
import { seeLanguageWeeks } from "@zoonk/core/schools/language/language-weeks";
import { seeLanguageStudent } from "@zoonk/core/schools/language/placement";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { isUuid } from "@zoonk/utils/uuid";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { LearningNow } from "./learning-now";
import { Roster } from "./roster";
import { weeklyShare } from "./week";

type Path = { classSubjectId: string; personId?: string };
export async function LanguagePages({
  params,
  searchParams,
}: {
  params: Promise<Path>;
  searchParams: Promise<{ week?: string }>;
}) {
  const [{ classSubjectId, personId }, { week }, t, locale] = await Promise.all([
    params,
    searchParams,
    getExtracted(),
    getAppLocale(),
  ]);

  if (!isUuid(classSubjectId) || (personId && !isUuid(personId))) {
    notFound();
  }

  const answer = await askSchoolNow(seeLanguageWeeks, { classSubjectId });
  const path = `/classes/language/${classSubjectId}`;

  if (answer.status === "signedOut") {
    return <SignInGate next={path} />;
  }

  const report = readyOrMissing(answer);
  const title = t("Minutes a week");

  if (!personId) {
    return (
      <PlaceChildPage
        title={title}
        measure="column"
        back={{ href: getClassPath(report.classId), label: t("Class") }}
      >
        <Roster report={report} classSubjectId={classSubjectId} />
      </PlaceChildPage>
    );
  }

  const selected = week ? report.weeks.find((one) => one.from === week) : report.weeks[0];
  const student = selected?.students.find((one) => one.personId === personId);

  if (!student) {
    notFound();
  }

  const { minutes, target, name, days } = student;
  const { courseId } = report;
  const place = await askSchoolNow(seeLanguageStudent, { classSubjectId, courseId, personId });

  return (
    <PlaceChildPage title={name.full} measure="column" back={{ href: path, label: title }}>
      <CoverShelf>
        <SchoolCover
          ground="language"
          art={
            <PersonFace
              size={108}
              person={{ id: personId, name: name.full }}
              share={weeklyShare(student)}
            />
          }
          title={
            target
              ? t("{minutes} of {target} min", { minutes: String(minutes), target: String(target) })
              : t("{minutes} min", { minutes: String(minutes) })
          }
          line={
            <span className="flex gap-3">
              {days.map(({ date, seconds }) => (
                <span className="flex flex-col items-center text-sm" key={date}>
                  <span>
                    {formatIsoDate({ isoDate: date, locale, role: "weekday", today: date }).slice(
                      0,
                      1,
                    )}
                  </span>
                  <b>{Math.floor(seconds / 60)}</b>
                </span>
              ))}
            </span>
          }
        />
      </CoverShelf>
      {place.status === "ready" && (
        <LearningNow
          classSubjectId={classSubjectId}
          personId={personId}
          courseId={courseId}
          name={name.short}
          place={place.data}
          canTeach={report.canTeach}
        />
      )}
    </PlaceChildPage>
  );
}
