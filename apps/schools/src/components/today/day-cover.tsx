"use client";

import { getRollPath } from "@/lib/school-paths";
import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { type Today, type TodayMeeting } from "@zoonk/core/schools/day/list-today";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type ComingLesson } from "@zoonk/core/schools/teaching/get-plan-list";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatClockTime } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { SavedOnPhone } from "../attendance/saved-on-phone";
import { SchoolCrest } from "../class/school-crest";
import { ClassCircle } from "../look/class-circle";
import { HereChip } from "../look/here-chip";
import { getSubjectPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { GetReady, StartClass } from "./class-actions";
import { FinishAnswers, FinishRest, useFinishTitle } from "./finish-question";
import { type DayStep } from "./pick-now";
import { useFinish } from "./use-finish";
import { type WaitingLine } from "./use-waiting-lines";
import { getLinePicture } from "./use-waiting-things";

type School = Today["schools"][number];

/** The class, or its subject for whoever has one class and several subjects in it. */
export type NameClass = (
  one: Pick<TodayMeeting, "className" | "languages" | "subjectName">,
) => string;

/** On which day and at what time, for a class that isn't on. */
function useWhen() {
  const t = useExtracted();
  const locale = useAppLocale();

  return ({ day, name, starts }: { day?: string; name: string; starts: string | null }) => {
    const time = starts && formatClockTime({ locale, time: starts });

    if (day && time) {
      return t({
        description:
          "[date-and-time] A class with the day and the time it's next, such as “7B, Monday at 9:00”. {day} is written for the middle of a line.",
        message: "{name}, {day} at {time}",
        values: { day, name, time },
      });
    }

    return [name, day ?? time].filter(Boolean).join(", ");
  };
}

function Line({ children, school }: { children: React.ReactNode; school: School | null }) {
  return school ? (
    <span className="inline-flex items-center gap-2">
      <SchoolCrest className="size-5" isNamed school={school} />
      {children}
    </span>
  ) : (
    children
  );
}

function getTopic({ coming, meeting }: { coming: ComingLesson | null; meeting: TodayMeeting }) {
  const planned = meeting.plans.flatMap(({ title }) => title ?? []).join(", ");
  const title = planned || (meeting.plans.length === 0 ? coming?.lesson?.title : undefined);

  return {
    picture:
      meeting.plans.find(({ picture }) => picture)?.picture ??
      (meeting.plans.length === 0 ? coming?.lesson?.picture : null) ??
      getSubjectPicture({
        languages: meeting.languages,
        subjectKey: meeting.subjectKey ?? coming?.subjectKey ?? null,
      }),
    // One that stands for all of a class's subjects goes by the one it's about.
    subjectName: meeting.subjectName ?? (title ? coming?.subjectName : null) ?? null,
    title,
  };
}

/** Under what the class is about: which one it is, and when or what its last one left written. */
function useUnder() {
  const locale = useAppLocale();
  const showWhen = useWhen();

  return ({
    isOn,
    meeting: { languages, note, starts, subjectName },
    name,
    topic,
  }: {
    isOn: boolean;
    meeting: Pick<TodayMeeting, "languages" | "note" | "starts" | "subjectName">;
    name: string;
    topic: string | undefined;
  }): string => {
    const subject = subjectName && readName({ language: locale, languages, name: subjectName });
    // With nothing said of what it's about, the class is the title and its subject the line.
    const under = topic || name === subject ? name : (subject ?? "");

    return isOn
      ? [under, note && `“${note}”`].filter(Boolean).join(", ")
      : showWhen({ name: under, starts });
  };
}

/** While the class packs up. */
export function FinishCover({
  meeting,
  name,
  onAdding,
  onSaid,
  picture,
  school,
  takesPhotos,
  topic,
}: {
  meeting: TodayMeeting;
  name: string;
  onAdding: (isAdding: boolean) => void;
  onSaid: () => void;
  picture: LessonIcon;
  school: School | null;
  takesPhotos: boolean;
  topic: string | undefined;
}) {
  const askFinish = useFinishTitle();
  const finish = useFinish({ meeting, onSaid });
  const isPlanned = meeting.plans.length > 0;

  return (
    <SchoolCover
      actions={<FinishAnswers finish={finish} isPlanned={isPlanned} />}
      line={<Line school={school}>{[name, topic].filter(Boolean).join(", ")}</Line>}
      note={
        <FinishRest
          finish={finish}
          isPlanned={isPlanned}
          onAdding={onAdding}
          takesPhotos={takesPhotos}
        />
      }
      picture={picture}
      title={askFinish({ className: meeting.className, isPlanned })}
    />
  );
}

/** A phone with no signal kept none of the pictures, and a class's circle needs no file. */
function toArt({
  className,
  isKept,
  picture,
}: {
  className: string;
  isKept: boolean;
  picture: LessonIcon;
}) {
  return isKept
    ? { art: <ClassCircle className="size-24 sm:size-32" isNamed name={className} /> }
    : { picture };
}

/** The class that's on, next today or over with its attendance owed. */
export function ClassCover({
  coming,
  hasLessons,
  isKept,
  isOwed,
  isUnsent,
  meeting,
  nameClass,
  onAdding,
  onSaid,
  school,
  step,
  takesPhotos,
}: {
  /** What this class would do, when nobody planned it. */
  coming: ComingLesson | null;
  /** With none of our plans there's nothing to start: a class has its topic and its page. */
  hasLessons: boolean;
  /** Drawn from what this phone kept, so attendance is all there is to open. */
  isKept: boolean;
  isOwed: boolean;
  /** Its attendance is on this phone and nowhere else yet. */
  isUnsent: boolean;
  meeting: TodayMeeting;
  nameClass: NameClass;
  onAdding: (isAdding: boolean) => void;
  onSaid: () => void;
  school: School | null;
  step: DayStep;
  takesPhotos: boolean;
}) {
  const t = useExtracted();
  const sayUnder = useUnder();
  const { classId, day, roll } = meeting;
  const { picture, subjectName, title } = getTopic({ coming, meeting });
  const name = nameClass({ ...meeting, subjectName });
  const rollHref = getRollPath({ classId, day, slot: roll?.slot });

  if (step === "finish" && !isKept) {
    return (
      <FinishCover
        meeting={meeting}
        name={name}
        onAdding={onAdding}
        onSaid={onSaid}
        picture={picture}
        school={school}
        takesPhotos={takesPhotos}
        topic={title}
      />
    );
  }

  const isToWrite =
    !isKept &&
    step !== "attendance" &&
    meeting.plans.length === 0 &&
    coming?.lesson?.isWritten === false;

  const startsClass = isKept ? null : (
    <StartClass
      coming={coming}
      hasLessons={hasLessons}
      isReady={step === "ready"}
      meeting={meeting}
    />
  );

  return (
    <SchoolCover
      {...toArt({ className: meeting.className, isKept, picture })}
      actions={
        step === "attendance" ? (
          <EnterLink href={rollHref} size="lg">
            {t("Take attendance")}
          </EnterLink>
        ) : (
          startsClass
        )
      }
      chip={roll?.taken && <HereChip href={rollHref} taken={roll.taken} />}
      line={
        <Line school={school}>
          {sayUnder({
            isOn: step !== "ready" && !isOwed,
            meeting: { ...meeting, subjectName },
            name,
            topic: title,
          })}
        </Line>
      }
      note={isUnsent ? <SavedOnPhone /> : isToWrite && t("Ready in about 10 minutes")}
      title={title ?? name}
    />
  );
}

/** With no class left today: the first one to come, to get ready. */
export function NextClassCover({
  coming,
  day,
  nameClass,
  school,
}: {
  coming: ComingLesson;
  /** Written for the middle of a line. */
  day: string;
  nameClass: NameClass;
  school: School | null;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const showWhen = useWhen();
  const { languages, lesson, subjectName, time } = coming;
  const name = nameClass(coming);
  const subject = readName({ language: locale, languages, name: subjectName });

  return (
    <SchoolCover
      actions={<GetReady coming={coming} />}
      ground={lesson && !lesson.isWritten ? "unwritten" : "next"}
      line={
        <Line school={school}>
          {showWhen({
            day,
            name: lesson || name === subject ? name : subject,
            starts: time?.starts ?? null,
          })}
        </Line>
      }
      note={lesson && !lesson.isWritten && t("Ready in about 10 minutes")}
      picture={lesson?.picture ?? getSubjectPicture(coming)}
      title={lesson?.title ?? name}
    />
  );
}

/** Somebody who can't wait for a class to end, or the first thing for whoever has none. */
export function LineCover({
  line: { action, end, href, kind, quantity, school, title, until },
}: {
  line: WaitingLine;
}) {
  return (
    <SchoolCover
      actions={
        // Who asked for somebody is never fetched ahead, since opening it is written down.
        <EnterLink
          aria-label={`${action}: ${title}`}
          href={href}
          prefetch={kind === "ask" ? false : undefined}
          size="lg"
        >
          {action}
        </EnterLink>
      }
      ground={kind === "missing" ? "alarm" : "needed"}
      line={
        <>
          {school && (
            <SchoolCrest className="me-2 inline-flex size-5 align-middle" isNamed school={school} />
          )}
          {until ?? quantity ?? end}
        </>
      }
      picture={getLinePicture({ kind })}
      title={title}
    />
  );
}
