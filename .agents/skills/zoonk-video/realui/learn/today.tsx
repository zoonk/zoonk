import { type GoalNext, type GoalStop } from "@repo/packages/core/src/sets/set-contract.ts";
// Today (/today) on a phone for the career goal, from the repo's TodayScreen with a realistic GoalTodayView.
import { type GoalMission } from "@repo/packages/learn/src/missions/mission-links.ts";
import { type TodayActions } from "@repo/packages/learn/src/today/today-context.tsx";
import { TodayScreen } from "@repo/packages/learn/src/today/today-screen.tsx";
import { type ComponentProps, useEffect } from "react";
import { CAREER_GOAL_ID, MISSION_LINKS, S, TabShell, ZU, actions, type ViewProps } from "./common";

type GoalTodayView = ComponentProps<typeof TodayScreen>["today"];

const SET_ID = "5b0e8a52-6f0b-4a8e-9a43-1f2d3c4b5a01";
const LESSON_MINUTES = [5, 6, 5];
const lessonId = (index: number) => `5b0e8a52-6f0b-4a8e-9a43-1f2d3c4b5b0${index}`;

/** The week of Tue, Nov 3, Monday first; `studied` holds the days with a finished activity. */
function week({ studied, today }: { studied: string[]; today: string }): GoalTodayView["week"] {
  const days = ["02", "03", "04", "05", "06", "07", "08"].map((day) => {
    const date = `2026-11-${day}`;
    const done = studied.includes(date);
    return { date, seconds: done ? 360 : 0, studied: done };
  });

  return { days, daysStudied: studied.length, today };
}

type GoalNextSet = Extract<GoalNext, { status: "set" }>;

/**
 * The goal's first set: its first three lessons, named by the first one's chapter. A goal's first set
 * closes with nothing; the next set's name is the muted row under it. `done` finishes that many.
 */
export function firstSet({ done, lang }: { done: number; lang: "en" | "pt" }): GoalNextSet {
  const career = S(lang).career;
  const lessons = career.lessons.slice(0, 3);

  const stops: GoalStop[] = lessons.map(([title], index) => ({
    answeredShare: index < done ? 1 : 0,
    big: false,
    blockId: null,
    canSkip: index >= done,
    fullPaper: false,
    hold: null,
    key: `lesson:${lessonId(index)}`,
    kind: "lesson",
    lessonId: lessonId(index),
    minutes: LESSON_MINUTES[index] ?? 5,
    number: null,
    planItemId: null,
    questions: null,
    sessionId: null,
    status: index < done ? "done" : "todo",
    summary: null,
    title,
    wait: null,
  }));

  return {
    exam: null,
    following: { lessons: 3, title: career.lessons[3]![1] },
    nextKey: stops.find((stop) => stop.status !== "done")?.key ?? null,
    review: null,
    set: { id: SET_ID, kind: "lessons", stops, title: lessons[0]![1] },
    status: "set",
  };
}

function buildToday({
  done,
  lang,
  studied,
  today,
}: {
  done: number;
  lang: "en" | "pt";
  studied: string[];
  today: string;
}): GoalTodayView {
  const career = S(lang).career;
  const lessons = career.lessons.slice(0, 3);
  const goalNext = firstSet({ done, lang });
  const { stops } = goalNext.set;
  const next = stops.find((stop) => stop.status !== "done") ?? null;
  const opens = (stop: GoalStop | null) =>
    stop
      ? { goalId: CAREER_GOAL_ID, kind: "stop" as const, setId: SET_ID, stopKey: stop.key }
      : undefined;

  const missions: GoalMission[] = [
    done > 0
      ? { done: 1, kind: "somethingNew", status: "done", total: 1 }
      : {
          detail: { title: lessons[0]![0] },
          done: 0,
          kind: "somethingNew",
          opens: opens(next),
          status: "todo",
          total: 1,
        },
    {
      detail: { chapterTitle: lessons[1]![1] },
      done: Math.max(0, done - 1),
      kind: "finishChapter",
      opens: opens(next),
      status: done >= 3 ? "done" : "todo",
      total: 2,
    },
    { done: 0, kind: "askBuddy", opens: { kind: "buddy" }, status: "todo", total: 1 },
  ];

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
    lessonStatus: Object.fromEntries(stops.map((stop) => [stop.lessonId, "ready"])),
    missions,
    next: goalNext,
    notice: null,
    progress: { lessons: { done, total: 170 }, measure: "lessons", value: done / 170 },
    rebuild: null,
    sourceChange: null,
    suggestedGoal: null,
    uploadRequest: null,
    userId: "5b0e8a52-6f0b-4a8e-9a43-1f2d3c4b5a0a",
    week: week({ studied, today }),
  };
}

const ACTIONS = actions<TodayActions>({
  completedLessonsHref: "/completed-lessons",
  examHref: "/exam",
  missionLinks: MISSION_LINKS,
  mistakesHref: "/mistakes",
  savedLessonsHref: "/saved-lessons",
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

/** Tue, Nov 3, the plan's first day: its first three lessons. `done` finishes that many in order. */
function TodayView({ lang, q }: ViewProps) {
  const done = Math.max(0, Math.min(3, Number(q.get("done") ?? 0)));
  const today = "2026-11-03";
  useScrollTo(q, "[data-slot=today-week]");

  return (
    <Screen
      lang={lang}
      today={buildToday({ done, lang, studied: done > 0 ? [today] : [], today })}
    />
  );
}

/**
 * Thu, Nov 5, back after a day away (Tuesday stopped after one lesson): the same set where it was
 * left, Wednesday a plain ring, nothing owed.
 */
function TodayBackView({ lang, q }: ViewProps) {
  useScrollTo(q, "[data-slot=today-week]");

  return (
    <Screen
      lang={lang}
      today={buildToday({ done: 1, lang, studied: ["2026-11-03"], today: "2026-11-05" })}
    />
  );
}

export const views: Record<string, (p: ViewProps) => React.ReactNode> = {
  today: TodayView,
  "today-back": TodayBackView,
};
