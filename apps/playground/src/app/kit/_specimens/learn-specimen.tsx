"use client";

import learnFixtures from "@zoonk/core/fixtures/learn.json";
import pickedFixtures from "@zoonk/core/fixtures/picked-stage.json";
import { type GoalLearnView } from "@zoonk/core/view-models/learn/get-learn";
import { learnViewSchema, pickedStageSchema } from "@zoonk/core/view-models/learn/learn-contract";
import { type HomeActions } from "@zoonk/learn/home/home-context";
import { HomeScreen } from "@zoonk/learn/home/home-screen";
import { HomeShell } from "@zoonk/learn/home/home-shell";
import { PronunciationRow } from "@zoonk/learn/language/pronunciation-row";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { LearnShell, LearnShellContent, LearnShellMain } from "@zoonk/learn/shell/learn-shell";
import { ADAPTERS, BUDDY } from "../../design/moments/celebration-specimens";

const succeed = () => Promise.resolve(true);

const ACTIONS: HomeActions = {
  acceptNextLevel: succeed,
  chooseExamOption: () => Promise.resolve({ change: { canUndo: true, id: "change" } }),
  collectionHref: "#",
  courseHref: () => "#",
  dismissFocusTest: succeed,
  examHref: "#",
  keepStudying: succeed,
  lessonAgainHref: () => "#",
  missionLinks: {
    hrefs: {
      areaPractice: () => "#",
      buddy: "#",
      call: () => "#",
      mistakePractice: "#",
      mockChooser: "#",
      pronunciation: "#",
    },
    openStop: succeed,
  },
  newGoalHref: "#",
  open: () => ({ href: "#" }),
  openStage: () => null,
  prepare: succeed,
  readLesson: () => Promise.resolve(null),
  readStageAhead: () => null,
  refresh: () => null,
  reread: () => null,
  retryRebuild: succeed,
  skip: succeed,
  stageHref: () => "#",
  startFocusTest: succeed,
  startStop: succeed,
  undoExamChoice: succeed,
};

const LESSON_LIMIT = 10;

function getAllowance(left: number): GoalLearnView["allowance"] {
  const used = LESSON_LIMIT - left;

  return {
    activeGoals: { limit: 1, used: 1 },
    examPrep: { includesMockExams: false },
    generatedLessons: null,
    items: [
      {
        availableAt: null,
        dailyLimit: null,
        fairUseDailyLimit: null,
        kind: "lessonStart",
        remaining: left,
        rollingLimit: LESSON_LIMIT,
        totalLimit: null,
        usedLast30Days: used,
        usedToday: 0,
        usedTotal: used,
      },
    ],
    resets: { day: new Date("2027-01-01T00:00:00Z") },
    tier: "free",
  };
}

function getExam(stage: NonNullable<GoalLearnView["exam"]>["stage"]): GoalLearnView["exam"] {
  return {
    checklist: stage === "afterExam" ? [] : ["documents", "blackPen", "route", "examTime", "sleep"],
    day: { date: "2027-11-07", label: "Day 1", startTime: "13:30" },
    examName: "ENEM 2027",
    mocksTaken: 6,
    resultReported: false,
    sessionsDone: 74,
    stage,
    timeZone: "America/Sao_Paulo",
    tools: [],
  };
}

/** What the API adds to a fixture's view, whose instants and exam moment the fixtures keep as text. */
const ADDED: Readonly<Record<string, Partial<GoalLearnView>>> = {
  "exam-day": { exam: getExam("examDay") },
  "exam-over": { exam: getExam("afterExam") },
  "exam-tomorrow": { exam: getExam("dayBefore") },
  "few-lessons-left": { allowance: getAllowance(2) },
};

function readLearn(state: string): GoalLearnView {
  const [, fixture = learnFixtures["mid-stage"]] =
    Object.entries(learnFixtures).find(([key]) => key === state) ?? [];

  return {
    ...learnViewSchema.parse(fixture),
    allowance: null,
    exam: null,
    uploadRequest: null,
    ...ADDED[state],
  };
}

const HOST_ROWS = {
  pronunciation: (
    <PronunciationRow href="#" pronunciation={{ count: 3, words: ["gatto", "ciao", "giardino"] }} />
  ),
  uploadRequest: null,
};

/** The whole page inside the frame's main column, in every state core's fixtures hold. */
export function LearnSpecimen({ state }: { state: string }) {
  const view =
    state === "another-stage" || state === "another-stage-done"
      ? pickedStageSchema.parse(pickedFixtures[state === "another-stage" ? "ahead" : "done"])
      : null;

  const picked = view?.stage.id ? { id: view.stage.id, view } : null;

  return (
    <LearnProvider adapters={ADAPTERS}>
      <LearnShell>
        <LearnShellContent>
          <LearnShellMain className="pt-6">
            {state === "loading" ? (
              <HomeShell />
            ) : (
              <HomeScreen
                actions={ACTIONS}
                buddy={BUDDY}
                hostRows={HOST_ROWS}
                learn={readLearn(state)}
                picked={picked}
                readAt={0}
              />
            )}
          </LearnShellMain>
        </LearnShellContent>
      </LearnShell>
    </LearnProvider>
  );
}
