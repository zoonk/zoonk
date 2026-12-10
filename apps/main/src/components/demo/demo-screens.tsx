"use client";

import { type MockResult } from "@zoonk/core/exams/mocks/mock-contract";
import { type GoalTodayView } from "@zoonk/core/view-models/today/get-today";
import { ScoreHeading } from "@zoonk/learn/mock/mock-result-score";
import {
  NO_TODAY_HOST_NOTICES,
  type TodayActions,
  TodayScreenProvider,
} from "@zoonk/learn/today/today-context";
import { TodayHeading } from "@zoonk/learn/today/today-heading";
import { TodaySet } from "@zoonk/learn/today/today-set";
import { type DemoMockStory } from "./demo-stories";

const nothing = () => Promise.resolve(false);

/** Today's own actions, none of which does anything on a demo: nothing is saved or started. */
const DEMO_TODAY_ACTIONS: TodayActions = {
  acceptNextLevel: nothing,
  answerInsight: () => Promise.resolve(null),
  answerSuggestedGoal: nothing,
  archiveGoal: nothing,
  chooseExamOption: () => Promise.resolve(null),
  completedLessonsHref: "#",
  courseHref: () => "#",
  dismissFocusTest: nothing,
  examHref: "#",
  keepStudying: nothing,
  missionLinks: {
    hrefs: {
      areaPractice: () => "#",
      buddy: "#",
      call: () => "#",
      mockChooser: "#",
      pronunciation: "#",
    },
    openStop: nothing,
  },
  mistakesHref: "#",
  open: () => ({ href: "#" }),
  prepare: nothing,
  readLesson: () => Promise.resolve(null),
  refresh: () => null,
  reread: () => null,
  retryRebuild: nothing,
  savedLessonsHref: "#",
  skip: nothing,
  startFocusTest: nothing,
  undoExamChoice: nothing,
  weekSummaryHref: "#",
};

/** A plan's next lessons as the learner's Today draws them: its title and its set. */
export function DemoPlan({ today }: { today: GoalTodayView }) {
  return (
    <TodayScreenProvider
      value={{
        actions: DEMO_TODAY_ACTIONS,
        buddy: null,
        examOver: false,
        notices: NO_TODAY_HOST_NOTICES,
        preparing: false,
        today,
      }}
    >
      <div className="pb-6">
        <TodayHeading />
        {today.next.status === "set" && (
          <div className="mt-7" data-still-detail>
            <TodaySet next={today.next} />
          </div>
        )}
      </div>
    </TodayScreenProvider>
  );
}

function toMockResult(mock: DemoMockStory): MockResult {
  const scale = { max: mock.max, min: mock.min };
  const score = (mock.high + mock.low) / 2;

  return {
    areas: [],
    blank: 0,
    calibration: null,
    coherence: null,
    correct: 0,
    irt: { high: mock.high, low: mock.low, scale, score, se: 0, theta: 0 },
    minutesUsed: 0,
    net: null,
    plannedMinutes: 0,
    preparation: null,
    previous: null,
    scoring: "irt",
    topics: [],
    total: 0,
    unansweredAtTimeout: 0,
  };
}

/** A practice exam's estimated range, as its result screen opens. */
export function DemoMockResult({ mock }: { mock: DemoMockStory }) {
  return (
    <div className="pt-4 pb-8" data-still-detail>
      <ScoreHeading counts="rightAnswers" result={toMockResult(mock)} title={mock.title} />
    </div>
  );
}
