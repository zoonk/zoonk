"use client";

import { showNearDay } from "@/lib/school-clock";
import { getRollPath, getTeachPath } from "@/lib/school-paths";
import { type TodayMeeting } from "@zoonk/core/schools/day/list-today";
import { type ComingLesson } from "@zoonk/core/schools/teaching/get-plan-list";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatClockTime } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { getSubjectPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { getLessonPath } from "../today/coming-lessons";
import { getStep, hasBegun, isOver, pickNow } from "../today/pick-now";
import { useNow } from "../today/use-now";

type Subject = { key: string; languages: readonly string[]; name: string };

type Next = {
  /** Its lesson, planned or suggested. */
  coming: ComingLesson | null;
  isOn: boolean;
  /** One of today's. Null when the next is on another day. */
  meeting: TodayMeeting | null;
};

/** What's on or owed now, before anything that comes later. */
function pickNext({
  coming,
  meetings,
  now,
}: {
  coming: readonly ComingLesson[];
  meetings: TodayMeeting[];
  now: number;
}): Next {
  const { current, untaken } = pickNow({ meetings, now });
  const [first = null] = current;
  const isOn = first !== null && hasBegun(first, now) && !isOver(first, now);
  const meeting = isOn ? first : (untaken[0] ?? first);

  const isItsLesson = ({ time }: ComingLesson) =>
    meeting ? time?.day === meeting.day && time.slot === meeting.sessionSlot : time !== null;

  return { coming: coming.find((one) => isItsLesson(one)) ?? null, isOn, meeting };
}

/** One thing to press: attendance once the room fills up, then the class itself. Before that, its plan. */
function NextAction({
  hasLessons,
  next: { coming, isOn, meeting },
  now,
}: {
  hasLessons: boolean;
  next: Next;
  now: number;
}) {
  const t = useExtracted();
  const [plan] = meeting?.plans ?? [];

  if (
    meeting?.roll &&
    (isOn || isOver(meeting, now)) &&
    getStep({ meeting, now }) === "attendance"
  ) {
    const { classId, day, roll } = meeting;

    return (
      <EnterLink href={getRollPath({ classId, day, from: "class", slot: roll.slot })} size="lg">
        {t("Take attendance")}
      </EnterLink>
    );
  }

  if (plan && hasLessons && isOn && meeting?.state === "planned") {
    return (
      <EnterLink href={getTeachPath(plan.id)} size="lg">
        {t({ description: "[button] A teacher starts giving a class.", message: "Start class" })}
      </EnterLink>
    );
  }

  return (
    coming?.lesson && (
      <EnterLink href={getLessonPath(coming)} size="lg">
        {coming.lesson.planId
          ? t({ description: "[button] Opens the plan of a class.", message: "See the plan" })
          : t({ description: "[button] Plans the class this card is about.", message: "Plan it" })}
      </EnterLink>
    )
  );
}

function NextWhen({ next: { coming, isOn, meeting }, today }: { next: Next; today: string }) {
  const t = useExtracted();
  const locale = useAppLocale();

  if (isOn) {
    return t({ description: "A class is on at this moment.", message: "Now" });
  }

  const { day, starts } = meeting ?? coming?.time ?? { day: today, starts: null };

  const when = [
    day !== today && showNearDay({ day, locale, today }),
    starts && formatClockTime({ locale, time: starts }),
  ];

  return (
    <span className="inline-block first-letter:uppercase">{when.filter(Boolean).join(" ")}</span>
  );
}

/** What it's about, or its subject while nobody said. */
function toTopic({ next: { coming, meeting }, subject }: { next: Next; subject: Subject }) {
  const [plan] = meeting?.plans ?? [];
  const { key: subjectKey, languages, name } = subject;

  return {
    picture:
      plan?.picture ?? coming?.lesson?.picture ?? getSubjectPicture({ languages, subjectKey }),
    title: plan?.title ?? coming?.lesson?.title ?? name,
  };
}

/** What's next for one subject of a class, by the clock. With nothing to press, the doors say it all. */
export function NextCover({
  asOf,
  coming,
  hasLessons,
  meetings,
  subject,
  today,
}: {
  asOf: string;
  /** The next times it meets, the soonest first. */
  coming: readonly ComingLesson[];
  hasLessons: boolean;
  /** Its own, of today. */
  meetings: TodayMeeting[];
  subject: Subject;
  /** The school's day. */
  today: string;
}) {
  const now = useNow(asOf);
  const next = pickNext({ coming, meetings, now });
  const topic = toTopic({ next, subject });

  if (!next.meeting && !next.coming) {
    return null;
  }

  return (
    <CoverShelf>
      <SchoolCover
        actions={<NextAction hasLessons={hasLessons} next={next} now={now} />}
        line={<NextWhen next={next} today={today} />}
        {...topic}
      />
    </CoverShelf>
  );
}
