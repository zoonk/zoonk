"use client";

import { getDays, showNearDay } from "@/lib/school-clock";
import { getClassPath } from "@/lib/school-paths";
import { getClassMark } from "@zoonk/core/schools/classes/class-mark";
import { type Today } from "@zoonk/core/schools/day/list-today";
import { type ComingLesson } from "@zoonk/core/schools/teaching/get-plan-list";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatClockTime } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { ClassCircle } from "../look/class-circle";
import { useNow } from "../today/use-now";

type OwnClass = Today["classes"][number];

/** The room a class's circle leaves for the ring of the one that's on. */
const CIRCLE_SIZE = "86cqw";

function isOn({
  classId,
  meetings,
  now,
}: Pick<Today, "meetings"> & { classId: string; now: number }) {
  return meetings.some(
    ({ classId: id, endsAt, startsAt }) =>
      id === classId &&
      startsAt !== null &&
      endsAt !== null &&
      Date.parse(startsAt) <= now &&
      now < Date.parse(endsAt),
  );
}

/** A teacher's classes, the one that's next first, each with what it's about and when. */
export function OwnClasses({
  coming,
  today: { asOf, classes, meetings, schools },
}: {
  coming: readonly ComingLesson[];
  today: Pick<Today, "asOf" | "classes" | "meetings" | "schools">;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const now = useNow(asOf);
  const days = getDays({ now, schools });

  const showWhen = ({ next, schoolId }: OwnClass) =>
    next &&
    [
      next.day !== days.get(schoolId) &&
        showNearDay({ day: next.day, locale, today: days.get(schoolId) ?? next.day }),
      formatClockTime({ locale, time: next.starts }),
    ]
      .filter(Boolean)
      .join(" ");

  const findTopic = ({ classId, next }: OwnClass) => {
    const planned = meetings.find(
      (one) => one.classId === classId && one.day === next?.day && one.starts === next.starts,
    )?.plans[0]?.title;

    return (
      planned ??
      coming.find(({ classId: id, time }) => id === classId && time?.day === next?.day)?.lesson
        ?.title
    );
  };

  return (
    <PictureCards>
      {classes.map((one) => {
        const { classId, className, schoolId } = one;
        const on = isOn({ classId, meetings, now });
        // What the circle had to cut is written whole, and says more than the topic.
        const isCut = getClassMark(className) !== className.replaceAll(/\s+/gu, "");
        const topic = findTopic(one);

        const when = on
          ? t({ description: "A class is on at this moment.", message: "Now" })
          : showWhen(one);

        return (
          <PictureCard
            art={
              <ClassCircle
                className="**:data-[slot=class-circle-face]:bg-background"
                crest={
                  schools.length > 1 ? (schools.find(({ id }) => id === schoolId) ?? null) : null
                }
                isNamed={isCut || !topic}
                name={className}
                size={CIRCLE_SIZE}
                state={on ? "now" : "plain"}
              />
            }
            key={classId}
            open={{ href: getClassPath(classId) }}
            title={isCut ? className : (topic ?? className)}
          >
            {when && <span className="inline-block first-letter:uppercase">{when}</span>}
          </PictureCard>
        );
      })}
    </PictureCards>
  );
}
