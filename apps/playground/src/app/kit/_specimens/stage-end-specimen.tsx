"use client";

import { type RoadStage } from "@zoonk/learn/_components/road";
import { StageEndScreen } from "@zoonk/learn/session/story/story-stage-end";
import { StageLessonScreen } from "@zoonk/learn/session/story/story-stage-lesson";
import { useState } from "react";
import { BUDDY } from "../../design/moments/celebration-specimens";
import { getStages } from "./learn-fixtures";
import { StageScreen } from "./stage-screen";

type End = Omit<React.ComponentProps<typeof StageEndScreen>, "arrives" | "buddy">;

const TOTAL = 28;

function finish({
  closer,
  goal,
  number,
  next = number + 1,
  total = TOTAL,
}: {
  closer?: NonNullable<RoadStage["closer"]>["kind"];
  goal: End["goal"];
  next?: number;
  number: number;
  total?: number;
}): End {
  return { goal, number, stages: getStages({ at: next, closer, total }), total };
}

const PHOTOGRAPHY = { from: 0.396, name: "Photography", to: 0.427 };

const ENDS: Readonly<Record<string, End>> = {
  call: finish({
    closer: "call",
    goal: { from: 0.24, name: "A1", to: 0.27 },
    next: 9.5,
    number: 9,
  }),
  decimal: finish({ goal: { from: 0.142, name: "ENEM 2027", to: 0.1446 }, number: 17, total: 260 }),
  first: finish({ goal: { from: 0, name: "Photography", to: 0.021 }, number: 1 }),
  last: finish({
    goal: { from: 0.93, name: "Photography", to: 1 },
    next: 12,
    number: 11,
    total: 11,
  }),
  long: finish({
    goal: { from: 0.442, name: "Wahrscheinlichkeitsrechnung und Statistik", to: 0.4454 },
    number: 117,
    total: 260,
  }),
  stage: finish({ goal: PHOTOGRAPHY, number: 11 }),
  trickster: finish({
    goal: { from: 0.44, name: "Photography", to: 0.47 },
    next: 12.5,
    number: 12,
  }),
};

/** Each Continue finishes the next stage, so the one motion plays; the Trickster stands after every third. */
const LIVE: readonly End[] = [
  finish({ goal: { from: 0.36, name: "Photography", to: 0.396 }, number: 10 }),
  finish({ goal: PHOTOGRAPHY, number: 11 }),
  finish({ goal: { from: 0.427, name: "Photography", to: 0.47 }, next: 12.5, number: 12 }),
];

function Live() {
  const [turn, setTurn] = useState(0);
  const end = LIVE[turn % LIVE.length];

  return (
    end && (
      <StageScreen
        current={0}
        key={turn}
        onContinue={() => setTurn(turn + 1)}
        shot={{ body: <StageEndScreen {...end} arrives={turn > 0} buddy={BUDDY} /> }}
        total={1}
      />
    )
  );
}

export function StageEndSpecimen({ state }: { state: string }) {
  if (state === "live") {
    return <Live />;
  }

  const end = ENDS[state] ?? ENDS.stage;

  return (
    end && (
      <StageScreen
        current={0}
        shot={{ body: <StageEndScreen {...end} arrives={false} buddy={BUDDY} /> }}
        total={1}
      />
    )
  );
}

type Lesson = Omit<React.ComponentProps<typeof StageLessonScreen>, "arrives">;

const LESSONS: Readonly<Record<string, Lesson>> = {
  first: {
    brainPower: 18,
    goalLessonsDone: 1,
    stage: { lessonsDone: 1, lessonsTotal: 2, number: 1 },
  },
  last: {
    brainPower: 18,
    goalLessonsDone: 41,
    stage: { lessonsDone: 4, lessonsTotal: 4, number: 11 },
  },
  mid: {
    brainPower: 18,
    goalLessonsDone: 39,
    stage: { lessonsDone: 2, lessonsTotal: 4, number: 11 },
  },
  one: {
    brainPower: 0,
    goalLessonsDone: 12,
    stage: { lessonsDone: 1, lessonsTotal: 1, number: 6 },
  },
};

const STAGE_LESSONS = 4;
const DONE_BEFORE = 37;

function LiveLesson() {
  const [turn, setTurn] = useState(0);
  const lessonsDone = (turn % STAGE_LESSONS) + 1;

  return (
    <StageScreen
      current={0}
      key={turn}
      onContinue={() => setTurn(turn + 1)}
      shot={{
        body: (
          <StageLessonScreen
            arrives={turn > 0}
            brainPower={18}
            goalLessonsDone={DONE_BEFORE + lessonsDone}
            stage={{ lessonsDone, lessonsTotal: STAGE_LESSONS, number: 11 }}
          />
        ),
      }}
      total={1}
    />
  );
}

export function StageLessonSpecimen({ state }: { state: string }) {
  const lesson = LESSONS[state];

  return lesson ? (
    <StageScreen
      current={0}
      shot={{ body: <StageLessonScreen arrives={false} {...lesson} /> }}
      total={1}
    />
  ) : (
    <LiveLesson />
  );
}
