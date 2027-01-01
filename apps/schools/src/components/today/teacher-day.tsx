"use client";

import { showNearDay } from "@/lib/school-clock";
import { type StuckToday } from "@zoonk/core/schools/day/get-stuck-today";
import { type Today, type TodayMeeting } from "@zoonk/core/schools/day/list-today";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type ComingLesson } from "@zoonk/core/schools/teaching/get-plan-list";
import { type PlanNews } from "@zoonk/core/schools/teaching/plan-news";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";
import { SavedOnPhone } from "../attendance/saved-on-phone";
import { DayRoad } from "../look/day-road";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { WaitingCards, WaitingList } from "../look/waiting-cards";
import { ClassCover, LineCover, type NameClass, NextClassCover } from "./day-cover";
import { FinishSheet } from "./finish-sheet";
import { getMeetingKey, getStep, hasBegun } from "./pick-now";
import { useNow } from "./use-now";
import { useOwnDay } from "./use-own-day";
import { useRoad } from "./use-road";
import { useRoundTestLines } from "./use-round-test-lines";
import { type WaitingLine, type WaitingSchool, useWaitingLines } from "./use-waiting-lines";
import { useWaitingThings } from "./use-waiting-things";
import { type LineKind } from "./waiting-order";
import { WAITING_PATH } from "./waiting-path";

const NOTHING: readonly never[] = [];

/** Nobody finishes a class before a child who can't be found, or who asked for them. */
const CANT_WAIT = new Set<LineKind>(["ask", "missing"]);

export type OwnDay = {
  /** The next lesson of each class and subject. */
  coming?: readonly ComingLesson[];
  counts?: Parameters<typeof useWaitingLines>[0]["counts"];
  news?: readonly PlanNews[];
  /** What waits for them besides their classes. */
  schools?: readonly WaitingSchool[];
  /** Read apart from the rest, so the class that's on never waits for it, nor fails with it. */
  stuck?: Promise<StuckToday[]> | null;
  today: Today;
};

type Cover =
  | { is: "class"; isOwed: boolean; meeting: TodayMeeting }
  | { is: "line"; line: WaitingLine }
  | { is: "next"; coming: ComingLesson };

/** The one thing the page is about, by the clock and never by a guess. */
function pickCover({
  coming,
  current: [current],
  lines: [line],
  now,
  owed: [owed],
}: {
  coming: readonly ComingLesson[];
  current: readonly TodayMeeting[];
  lines: readonly WaitingLine[];
  now: number;
  /** Over today, with nobody's word on who was there. */
  owed: readonly TodayMeeting[];
}): Cover | null {
  if (line && CANT_WAIT.has(line.kind)) {
    return { is: "line", line };
  }

  if (owed && !(current && hasBegun(current, now))) {
    return { is: "class", isOwed: true, meeting: owed };
  }

  if (current) {
    return { is: "class", isOwed: false, meeting: current };
  }

  const next = coming.find(({ time }) => time);

  if (next) {
    return { coming: next, is: "next" };
  }

  return line ? { is: "line", line } : null;
}

/** Who's stuck joins the end of what waits once it's read, and nothing over it moves. */
function useStuck(stuck: Promise<StuckToday[]> | null): readonly StuckToday[] {
  const [groups, setGroups] = useState<readonly StuckToday[]>(NOTHING);

  useEffect(() => {
    let isShown = true;

    void safeAsync(async () => stuck).then(({ data }) => {
      if (data && isShown) {
        setGroups(data);
      }
    });

    return () => {
      isShown = false;
    };
  }, [stuck]);

  return groups;
}

function useDayParts({
  coming = NOTHING,
  counts = null,
  isKept = false,
  news = NOTHING,
  schools = NOTHING,
  stuck = null,
  today,
}: OwnDay & { isKept?: boolean }) {
  const now = useNow(today.asOf);
  const own = useOwnDay({ coming, now, today });
  const roundTests = useRoundTestLines(today);
  const [asked, setAsked] = useState<TodayMeeting | null>(null);

  // A child who can't be found comes before any test.
  const lines = [...useWaitingLines({ counts, now, schools }), ...(isKept ? [] : roundTests)];
  const { current, unsaid, untaken } = own.day;
  const cover = pickCover({ coming, current, lines, now, owed: untaken });
  const shown = cover?.is === "class" ? cover.meeting : null;

  const things = useWaitingThings({
    crestOf: own.crestOf,
    dayAt: own.dayAt,
    lines: lines.filter((line) => !(cover?.is === "line" && cover.line === line)),
    // A class that's on and isn't the cover is still theirs to open.
    meetings: current.filter((meeting) => meeting !== shown && hasBegun(meeting, now)),
    news,
    onFinish: setAsked,
    owed: [
      ...untaken
        .filter((meeting) => meeting !== shown)
        .map((meeting) => ({ ...meeting, slot: meeting.roll?.slot })),
      ...today.untaken,
    ],
    stuck: useStuck(stuck),
    today,
    unsaid,
  });

  const takesPhotos = ({ schoolId }: { schoolId: string }) =>
    today.schools.some(({ id, letsStudentsIn }) => id === schoolId && letsStudentsIn);

  const sheet = asked && (
    <FinishSheet
      key={getMeetingKey(asked)}
      meeting={asked}
      onClose={() => setAsked(null)}
      onSaid={() => {
        own.onSaid(asked);
        setAsked(null);
      }}
      takesPhotos={takesPhotos(asked)}
    />
  );

  return { ...own, cover, now, sheet, takesPhotos, things: isKept ? [] : things };
}

function CoverNow({
  cover,
  day: { crestOf, dayAt, findComing, isUnsent, onSaid, takesPhotos },
  isKept,
  now,
  today: { classes, schools },
}: {
  cover: Cover;
  day: Pick<
    ReturnType<typeof useDayParts>,
    "crestOf" | "dayAt" | "findComing" | "isUnsent" | "onSaid" | "takesPhotos"
  >;
  isKept: boolean;
  now: number;
  today: Pick<Today, "classes" | "schools">;
}) {
  const locale = useAppLocale();
  const [only] = classes.length === 1 ? classes : [];

  const nameClass: NameClass = ({ className, languages, subjectName }) =>
    only && only.subjects.length > 1 && subjectName
      ? readName({ language: locale, languages, name: subjectName })
      : className;

  if (cover.is === "line") {
    return <LineCover line={cover.line} />;
  }

  if (cover.is === "next") {
    const { coming } = cover;
    const today = dayAt(coming.schoolId);

    return (
      !isKept && (
        <NextClassCover
          coming={coming}
          day={showNearDay({ day: coming.time?.day ?? today, locale, today })}
          nameClass={nameClass}
          school={crestOf(coming)}
        />
      )
    );
  }

  const { isOwed, meeting } = cover;

  return (
    <ClassCover
      coming={findComing(meeting)}
      hasLessons={schools.some(({ hasLessons, id }) => id === meeting.schoolId && hasLessons)}
      isKept={isKept}
      isOwed={isOwed}
      isUnsent={isUnsent(meeting)}
      key={getMeetingKey(meeting)}
      meeting={meeting}
      nameClass={nameClass}
      onSaid={() => onSaid(meeting)}
      school={crestOf(meeting)}
      step={getStep({ meeting, now })}
      takesPhotos={takesPhotos(meeting)}
    />
  );
}

/** A teacher's day in every school they work at: their classes, the one that's on and what waits for them. */
export function TeacherDay({
  hasMore = false,
  isKept = false,
  ...own
}: OwnDay & {
  /** Something else on the page is to do, so an empty day says nothing. */
  hasMore?: boolean;
  /** Drawn from what this phone kept, so attendance is all there is to open. */
  isKept?: boolean;
}) {
  const t = useExtracted();
  const { coming = NOTHING, today } = own;
  const { cover, now, sheet, things, ...day } = useDayParts({ ...own, isKept });
  const stops = useRoad({ ...day, coming, isKept, now, today });
  // With no signal nobody knows what came in, so the page only says there's no internet.
  const isCalm = !cover && things.length === 0 && !hasMore && !isKept;
  const shownUnsent = cover?.is === "class" && day.isUnsent(cover.meeting) ? 1 : 0;

  return (
    <div className="flex flex-col gap-6 empty:hidden">
      <DayRoad stops={stops} />

      {(cover !== null || isCalm || things.length > 0) && (
        <CoverShelf>
          {cover && <CoverNow cover={cover} day={day} isKept={isKept} now={now} today={today} />}

          {isCalm && (
            <SchoolCover
              picture={getKindPicture("nothing")}
              title={today.hasClasses ? t("No classes coming up") : t("Nothing waiting for you")}
            />
          )}

          <WaitingCards moreHref={WAITING_PATH} things={things} />
        </CoverShelf>
      )}

      {/* Of a class with no cover here. Last, so nothing moves when it's sent. */}
      {day.unsent > shownUnsent && <SavedOnPhone />}
      {sheet}
    </div>
  );
}

/** All that waits, on a page of its own. What Today puts first is here too: nothing is left out. */
export function EverythingWaiting(own: OwnDay) {
  const t = useExtracted();
  const { cover, sheet, things } = useDayParts(own);

  return (
    <>
      {cover?.is === "line" && (
        <CoverShelf>
          <LineCover line={cover.line} />
        </CoverShelf>
      )}
      {things.length > 0 && <WaitingList things={things} />}
      {things.length === 0 && cover?.is !== "line" && (
        <CoverShelf>
          <SchoolCover picture={getKindPicture("nothing")} title={t("Nothing waiting for you")} />
        </CoverShelf>
      )}
      {sheet}
    </>
  );
}
