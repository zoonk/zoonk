import {
  PRACTICE_MINUTES_PER_QUESTION,
  toMinutes,
} from "@repo/packages/core/src/sessions/block-minutes.ts";
import { type GoalNext, type GoalStop } from "@repo/packages/core/src/stops/goal-next-contract.ts";
// Today (/today) on a phone for the career goal, from the repo's TodayScreen with a realistic GoalTodayView.
import { type GoalMission } from "@repo/packages/learn/src/missions/mission-links.ts";
import { type TodayActions } from "@repo/packages/learn/src/today/today-context.tsx";
import { TodayScreen } from "@repo/packages/learn/src/today/today-screen.tsx";
import { type ComponentProps, useEffect } from "react";
import { CAREER_GOAL_ID, MISSION_LINKS, S, TabShell, ZU, actions, type ViewProps } from "./common";
import { careerLessonTotal } from "./plan";

type GoalTodayView = ComponentProps<typeof TodayScreen>["today"];

const PRACTICE_QUESTIONS = 6;
/** Each lesson's minutes, in path order: inside the 2 to 5 a lesson's outline allows. */
const LESSON_MINUTES = [3, 4, 3, 4, 3, 4];
const lessonId = (index: number) => `5b0e8a52-6f0b-4a8e-9a43-1f2d3c4b5b0${index}`;

/** The week of Tue, Nov 3, Monday first; `studied` holds the days with a finished lesson and its seconds. */
function week({
  studied,
  today,
}: {
  studied: Record<string, number>;
  today: string;
}): GoalTodayView["week"] {
  const days = ["02", "03", "04", "05", "06", "07", "08"].map((day) => {
    const date = `2026-11-${day}`;
    const seconds = studied[date] ?? 0;
    return { date, seconds, studied: seconds > 0 };
  });

  return { days, daysStudied: Object.keys(studied).length, today };
}

type GoalNextStudy = Extract<GoalNext, { status: "study" }>;

function lessonStop(lang: "en" | "pt", index: number, done: boolean): GoalStop {
  const [title] = S(lang).career.lessons[index]!;

  return {
    answeredShare: done ? 1 : 0,
    blockId: null,
    canSkip: !done,
    closes: null,
    fullPaper: false,
    hold: null,
    key: `lesson:${lessonId(index)}`,
    kind: "lesson",
    lessonId: lessonId(index),
    minutes: LESSON_MINUTES[index]!,
    number: null,
    planItemId: null,
    practiceKey: null,
    questions: null,
    sessionId: null,
    stage: null,
    status: done ? "done" : "todo",
    summary: null,
    title,
    wait: null,
  };
}

/** The questions on what a block taught that close it. */
const PRACTICE: GoalStop = {
  answeredShare: 0,
  blockId: null,
  canSkip: true,
  closes: "block",
  fullPaper: false,
  hold: null,
  key: "practice",
  kind: "practice",
  lessonId: null,
  minutes: toMinutes(PRACTICE_QUESTIONS * PRACTICE_MINUTES_PER_QUESTION),
  number: null,
  planItemId: null,
  practiceKey: null,
  questions: PRACTICE_QUESTIONS,
  sessionId: null,
  stage: null,
  status: "todo",
  summary: null,
  title: null,
  wait: null,
};

/**
 * The goal's blocks as core cuts them: a chapter's three lessons and the practice that closes them.
 * The next block's name is the muted row under it. `done` finishes that many of the first block's
 * lessons; with all three done, the second block is the open one.
 */
export function firstBlock({ done, lang }: { done: number; lang: "en" | "pt" }): GoalNextStudy {
  const career = S(lang).career;
  const second = done >= 3;
  const first = second ? 3 : 0;
  const stops: GoalStop[] = [first, first + 1, first + 2].map((index) =>
    lessonStop(lang, index, !second && index < done),
  );
  const all = [...stops, PRACTICE];

  return {
    block: { kind: "lessons", stops: all, subject: null, title: career.lessons[first]![1] },
    datedMock: null,
    exam: null,
    // The second module has more lessons than one block takes, so the block after it is its own too.
    following: { lessons: 3, title: career.lessons[3]![1] },
    nextKey: all.find((stop) => stop.status !== "done")?.key ?? null,
    returning: null,
    review: null,
    stage: {
      end: { kind: "trickster", planItemId: null, state: "todo", stopKey: "boss:1" },
      lessonsDone: done,
      lessonsTotal: 9,
      number: 1,
    },
    status: "study",
  };
}

/**
 * A new goal's day as core picks it: the lesson to start and, until the learner first asks the
 * buddy something, asking it. The plan's first block can't finish a chapter in two lessons, and a
 * first day has no review, practice or weak spot to offer.
 */
function dayMissions({
  lang,
  lessonDone,
  next,
}: {
  lang: "en" | "pt";
  lessonDone: boolean;
  next: GoalNextStudy;
}): GoalMission[] {
  const stop = next.block.stops.find((candidate) => candidate.key === next.nextKey) ?? null;
  const opens = stop
    ? { goalId: CAREER_GOAL_ID, kind: "stop" as const, stopKey: stop.key }
    : undefined;

  return [
    lessonDone
      ? { done: 1, kind: "somethingNew", status: "done", total: 1 }
      : {
          detail: { title: stop?.title ?? S(lang).career.lessons[0]![0] },
          done: 0,
          kind: "somethingNew",
          opens,
          status: "todo",
          total: 1,
        },
    { done: 0, kind: "askBuddy", opens: { kind: "buddy" }, status: "todo", total: 1 },
  ];
}

function buildToday({
  done,
  lang,
  lessonDoneToday,
  studied,
  today,
}: {
  done: number;
  lang: "en" | "pt";
  /** Whether today's new-lesson mission is done: a day's missions start over the next day. */
  lessonDoneToday: boolean;
  studied: Record<string, number>;
  today: string;
}): GoalTodayView {
  const career = S(lang).career;
  const next = firstBlock({ done, lang });
  const lessonStops = next.block.stops.filter((stop) => stop.lessonId);
  const total = careerLessonTotal();

  return {
    allowance: null,
    exam: null,
    examChoice: null,
    focusTest: null,
    goal: {
      displayName: career.title,
      examDocument: "notice",
      id: CAREER_GOAL_ID,
      kind: "learn",
      title: career.title,
    },
    insight: null,
    lessonStatus: Object.fromEntries(lessonStops.map((stop) => [stop.lessonId, "ready"])),
    missions: dayMissions({ lang, lessonDone: lessonDoneToday, next }),
    next,
    notice: null,
    progress: { lessons: { done, total }, measure: "lessons", value: done / total },
    rebuild: null,
    sourceChange: null,
    uploadRequest: null,
    userId: "5b0e8a52-6f0b-4a8e-9a43-1f2d3c4b5a0a",
    week: week({ studied, today }),
  };
}

const ACTIONS = actions<TodayActions>({
  examHref: "/exam",
  lessonsHref: "/lessons",
  missionLinks: MISSION_LINKS,
  mistakesHref: "/mistakes",
  weekSummaryHref: "/logbook",
});

/** Moves the page so a part below the first screen shows, as a learner scrolling to it would. */
function useScrollTo(q: URLSearchParams, selector: string) {
  const scroll = q.get("scroll");

  useEffect(() => {
    if (!scroll) {
      return;
    }

    const timer = setTimeout(() => {
      if (/^\d+$/.test(scroll)) {
        window.scrollTo(0, Number(scroll));
        return;
      }

      document.querySelector(selector)?.scrollIntoView({ block: "center" });
    }, 300);

    return () => clearTimeout(timer);
  }, [scroll, selector]);
}

function Screen({ lang, today }: { lang: "en" | "pt"; today: GoalTodayView }) {
  const career = S(lang).career;
  const studiedToday = today.week.days.some((day) => day.date === today.week.today && day.studied);
  const buddy = { ...ZU, studiedToday };
  const missionsDone = today.missions.filter((mission) => mission.status === "done").length;

  return (
    <TabShell
      buddy={buddy}
      goal={{ daysLeft: null, displayName: career.title, id: CAREER_GOAL_ID, kind: "learn" }}
      missions={{ done: missionsDone, total: today.missions.length }}
      tab="today"
    >
      <TodayScreen actions={ACTIONS} buddy={buddy} completedLessons readAt={0} today={today} />
    </TabShell>
  );
}

/** Minutes the first `done` lessons take. */
const minutesOf = (done: number) => LESSON_MINUTES.slice(0, done).reduce((sum, m) => sum + m, 0);

/**
 * Tue, Nov 3, the plan's first day: its first three lessons. `done` finishes that many in order;
 * at 3 the next block has opened.
 */
function TodayView({ lang, q }: ViewProps) {
  const done = Math.max(0, Math.min(3, Number(q.get("done") ?? 0)));
  const today = "2026-11-03";
  useScrollTo(q, "[data-slot=today-week]");

  return (
    <Screen
      lang={lang}
      today={buildToday({
        done,
        lang,
        lessonDoneToday: done > 0,
        studied: done > 0 ? { [today]: minutesOf(done) * 60 } : {},
        today,
      })}
    />
  );
}

/**
 * Thu, Nov 5, back after a day away, where `today&done=3` left Tuesday: the block it opened, Tuesday's
 * study time on its ring, Wednesday a plain ring, nothing owed, and a new day's missions.
 */
function TodayBackView({ lang, q }: ViewProps) {
  useScrollTo(q, "[data-slot=today-week]");

  return (
    <Screen
      lang={lang}
      today={buildToday({
        done: 3,
        lang,
        lessonDoneToday: false,
        studied: { "2026-11-03": minutesOf(3) * 60 },
        today: "2026-11-05",
      })}
    />
  );
}

export const views: Record<string, (p: ViewProps) => React.ReactNode> = {
  today: TodayView,
  "today-back": TodayBackView,
};
