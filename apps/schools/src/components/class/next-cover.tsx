"use client";

import { showNearDay } from "@/lib/school-clock";
import { getClassPlanPath, getRollPath } from "@/lib/school-paths";
import { type Today, type TodayMeeting } from "@zoonk/core/schools/day/list-today";
import { type ComingLesson } from "@zoonk/core/schools/teaching/get-plan-list";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatClockTime } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { getSubjectPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { GetReady, StartClass } from "../today/class-actions";
import { FinishCover } from "../today/day-cover";
import { type DayStep, getStep, hasBegun, isUntaken } from "../today/pick-now";
import { useNow } from "../today/use-now";
import { useOwnDay } from "../today/use-own-day";

type School = Today["schools"][number];
type Subject = { id: string; key: string; languages: string[]; name: string };

type Next = {
  coming: ComingLesson | null;
  isOwed: boolean;
  /** One of today's. Null when the next is on another day. */
  meeting: TodayMeeting | null;
};

/** What's on, then what's over and owes its attendance, then what comes next. */
function pickNext({
  coming,
  day: { current, untaken },
  findComing,
  now,
}: Pick<ReturnType<typeof useOwnDay>, "day" | "findComing"> & {
  coming: readonly ComingLesson[];
  now: number;
}): Next {
  const [first = null] = current;
  const [owed] = untaken;

  if (owed && !(first && hasBegun(first, now))) {
    return { coming: findComing(owed), isOwed: true, meeting: owed };
  }

  return {
    coming: first ? findComing(first) : (coming.find(({ time }) => time) ?? null),
    isOwed: false,
    meeting: first,
  };
}

/** The same button as on Today. The class is open already, so with nothing to suggest it's the way to plan it. */
function NextAction({
  classId,
  hasLessons,
  next: { coming, meeting },
  step,
  subjectId,
}: {
  classId: string;
  hasLessons: boolean;
  next: Next;
  step: DayStep | null;
  subjectId: string;
}) {
  const t = useExtracted();

  if (meeting?.roll && step === "attendance") {
    const { classId, day, roll } = meeting;

    return (
      <EnterLink href={getRollPath({ classId, day, from: "class", slot: roll.slot })} size="lg">
        {t("Take attendance")}
      </EnterLink>
    );
  }

  const hasPlan = hasLessons && meeting !== null && meeting.plans.length > 0;

  if (!hasPlan && !coming?.lesson) {
    return meeting && meeting.plans.length > 0 ? null : (
      <EnterLink href={getClassPlanPath(classId, { subjectId })} size="lg">
        {t({ description: "[button] Plans a class.", message: "Plan it" })}
      </EnterLink>
    );
  }

  return meeting ? (
    <StartClass
      coming={coming}
      hasLessons={hasLessons}
      isReady={step === "ready"}
      meeting={meeting}
    />
  ) : (
    coming && <GetReady coming={coming} />
  );
}

function NextWhen({
  isOn,
  next: { coming, meeting },
  today,
}: {
  isOn: boolean;
  next: Next;
  today: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  if (isOn) {
    return t({ description: "A class is on at this moment.", message: "Now" });
  }

  const { day, starts } = meeting ?? coming?.time ?? { day: today, starts: null };

  const when = [
    (day !== today || !starts) && showNearDay({ day, locale, today }),
    starts && formatClockTime({ locale, time: starts }),
  ];

  return (
    <span className="inline-block first-letter:uppercase">{when.filter(Boolean).join(" ")}</span>
  );
}

/** What it's about, or its subject while nobody said. */
function toTopic({ next: { coming, meeting }, subject }: { next: Next; subject: Subject }) {
  const planned = meeting?.plans.find(({ title }) => title);

  return {
    picture:
      planned?.picture ??
      coming?.lesson?.picture ??
      getSubjectPicture({ languages: subject.languages, subjectKey: subject.key }),
    title: planned?.title ?? coming?.lesson?.title,
  };
}

/** What's next for one subject of a class, by the clock, as on Today. */
export function NextCover({
  asOf,
  classId,
  coming,
  meetings,
  name,
  school,
  subject,
}: {
  asOf: string;
  classId: string;
  /** The next times it meets, the soonest first. */
  coming: readonly ComingLesson[];
  /** Its own, of today. */
  meetings: TodayMeeting[];
  name: string;
  school: School | undefined;
  subject: Subject;
}) {
  const now = useNow(asOf);
  const today = { meetings, schools: school ? [school] : [] };
  const { day, dayAt, findComing, onSaid } = useOwnDay({ coming, now, today });
  const next = pickNext({ coming, day, findComing, now });
  const { isOwed, meeting } = next;

  if (!meeting && !next.coming) {
    return null;
  }

  const topic = toTopic({ next, subject });
  // Over with nobody's word on who was there is attendance, however long ago it was.
  const step = meeting && (isOwed && isUntaken(meeting) ? "attendance" : getStep({ meeting, now }));

  return (
    <CoverShelf>
      {meeting && step === "finish" ? (
        <FinishCover
          meeting={meeting}
          name={name}
          onSaid={() => onSaid(meeting)}
          picture={topic.picture}
          school={null}
          takesPhotos={school?.letsStudentsIn ?? false}
          topic={topic.title}
        />
      ) : (
        <SchoolCover
          actions={
            <NextAction
              classId={classId}
              subjectId={subject.id}
              hasLessons={school?.hasLessons ?? false}
              next={next}
              step={step}
            />
          }
          line={
            <NextWhen
              isOn={step !== null && step !== "ready" && !isOwed}
              next={next}
              today={dayAt(school?.id ?? "")}
            />
          }
          picture={topic.picture}
          title={topic.title ?? subject.name}
        />
      )}
    </CoverShelf>
  );
}
