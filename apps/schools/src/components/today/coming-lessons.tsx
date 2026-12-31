"use client";

import { getClassPlanPath, getNewPlanPath, getPlanPath } from "@/lib/library-paths";
import { showNearDay } from "@/lib/school-clock";
import { getClassPath } from "@/lib/school-paths";
import { type ComingLesson } from "@zoonk/core/schools/teaching/get-plan-list";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatClockTime } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { SchoolCrest } from "../class/school-crest";
import { LessonRow } from "./lesson-row";

type School = { color: string | null; crestUrl: string | null; id: string; name: string };

function getLessonKey({ classSubjectId, gradeKey, time }: ComingLesson): string {
  return `${classSubjectId}:${gradeKey}:${time?.day}:${time?.slot}`;
}

/** Its plan, the page that plans it, or where the class's plans are when nothing says what comes next. */
export function getLessonPath({
  classId,
  classSubjectId,
  gradeKey,
  isOneOfSeveral,
  lesson,
  time,
}: ComingLesson): string {
  if (lesson?.planId) {
    return getPlanPath(lesson.planId);
  }

  if (lesson && time) {
    return getNewPlanPath({
      day: time.day,
      gradeKey: isOneOfSeveral ? gradeKey : null,
      itemId: lesson.itemId,
      slot: time.slot,
      subjectId: classSubjectId,
    });
  }

  return time ? getClassPlanPath(classId) : getClassPath(classId);
}

/** The next lesson of each class and subject, to get ready. One that's planned has its check. */
export function ComingLessons({
  dayAt,
  lessons,
  nameOf,
  schools,
}: {
  /** What day it is at a school, so a lesson of today says only its time. */
  dayAt: (schoolId: string) => string;
  lessons: readonly ComingLesson[];
  nameOf: (lesson: ComingLesson) => string;
  /** Empty for whoever works at one school. */
  schools: readonly School[];
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  if (lessons.length === 0) {
    return null;
  }

  // Before a year begins every lesson has the same day, and it's over the page once.
  const days = new Set(lessons.map(({ time }) => time?.day));

  return (
    <PageSection>
      <PageSectionTitle>
        {lessons.some(({ time }) => time)
          ? t("Next lessons")
          : t({ description: "The groups of students a school teaches.", message: "Classes" })}
      </PageSectionTitle>
      <ListGroup>
        {lessons.map((lesson) => {
          const { lesson: about, schoolId, subjectKey, time } = lesson;
          const today = dayAt(schoolId);
          const school = schools.find(({ id }) => id === schoolId);

          return (
            <LessonRow
              href={getLessonPath(lesson)}
              key={getLessonKey(lesson)}
              name={nameOf(lesson)}
              subjectKey={subjectKey}
              title={about?.title ?? null}
            >
              {about?.planId && (
                <>
                  <DoneMark />
                  <span className="sr-only">
                    {t({
                      description: "Over the classes a teacher has planned.",
                      message: "Planned",
                    })}
                  </span>
                </>
              )}
              {time && (time.starts ?? days.size > 1) && (
                <span className="inline-block first-letter:uppercase">
                  {[
                    (time.day !== today || !time.starts) &&
                      showNearDay({ day: time.day, locale, today }),
                    time.starts && formatClockTime({ locale, time: time.starts }),
                  ]
                    .filter(Boolean)
                    .join(" ")}
                </span>
              )}
              {school && <SchoolCrest className="size-5" isNamed school={school} />}
            </LessonRow>
          );
        })}
      </ListGroup>
    </PageSection>
  );
}
