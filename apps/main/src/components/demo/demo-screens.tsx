"use client";

import { type MockView } from "@zoonk/core/exams/mocks/mock-contract";
import { type GoalTodayView } from "@zoonk/core/view-models/today/get-today";
import { MockScoreCard } from "@zoonk/learn/mock/mock-result-view";
import { useMockVerdict } from "@zoonk/learn/mock/use-mock-verdict";
import {
  NO_TODAY_HOST_NOTICES,
  type TodayActions,
  TodayScreenProvider,
} from "@zoonk/learn/today/today-context";
import { TodayHeading } from "@zoonk/learn/today/today-heading";
import { TodaySet } from "@zoonk/learn/today/today-set";
import { type DemoMockStory } from "./demo-mock";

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

function toMockResult(mock: DemoMockStory): NonNullable<MockView["result"]> {
  const right = mock.answers.right;

  return {
    areas: mock.parts.map((part) => {
      const scale = { max: part.max, min: part.min };
      const score = (part.high + part.low) / 2;

      return {
        colorKey: "general" as const,
        correct: 0,
        name: part.name,
        score: { high: part.high, low: part.low, scale, score },
        secondsPerQuestion: 0,
        targetSecondsPerQuestion: null,
        total: 0,
      };
    }),
    blank: mock.answers.blank,
    calibration: null,
    coherence: null,
    correct: right,
    irt: {
      high: mock.high,
      low: mock.low,
      scale: { max: mock.max, min: mock.min },
      score: (mock.high + mock.low) / 2,
      se: 0,
      theta: 0,
    },
    minutesUsed: 0,
    net: null,
    plannedMinutes: 0,
    preparation: null,
    previous: null,
    scoring: "irt",
    topics: [],
    total: mock.answers.total,
    unansweredAtTimeout: 0,
  };
}

/** A practice exam's result as its screen opens: the range, the verdict, the answers and each part. */
export function DemoMockResult({ mock }: { mock: DemoMockStory }) {
  const result = toMockResult(mock);
  const verdict = useMockVerdict({ result, verdict: mock.verdict });

  return (
    <div className="pt-2 pb-8" data-still-detail="[data-slot=step-header]">
      <MockScoreCard counts="rightAnswers" result={result} title={mock.title} verdict={verdict} />
    </div>
  );
}
