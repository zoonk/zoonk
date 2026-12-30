"use client";

import { StageEndScreen } from "@zoonk/learn/session/story/story-stage-end";
import { StageLessonScreen } from "@zoonk/learn/session/story/story-stage-lesson";
import { useState } from "react";
import { BUDDY } from "../../design/moments/celebration-specimens";
import { readBeat } from "./next-fixtures";
import { StageScreen } from "./stage-screen";

type End = React.ComponentProps<typeof StageEndScreen>["end"];

function readEnd(name: Parameters<typeof readBeat>[0]): End {
  const { stage } = readBeat(name, "block");

  if (!stage) {
    throw new Error(`The ${name} story ends no stage`);
  }

  return stage;
}

const STAGE = readEnd("block-done");
const EXAM = readEnd("stage-end-exam");

const ENDS: Readonly<Record<string, End>> = {
  ahead: readEnd("stage-end-ahead"),
  call: readEnd("stage-end-call"),
  exam: EXAM,
  first: readEnd("stage-end-first"),
  last: readEnd("stage-end-last"),
  long: {
    ...STAGE,
    goal: {
      ...STAGE.goal,
      after: 0.4454,
      before: 0.442,
      displayName: "Wahrscheinlichkeitsrechnung und Statistik",
    },
  },
  slow: { ...EXAM, goal: { ...EXAM.goal, after: 0.1424, before: 0.1421 } },
  stage: STAGE,
  start: { ...EXAM, goal: { ...EXAM.goal, after: 0.0003, before: 0 } },
  trickster: readEnd("stage-end-trickster"),
};

/** Each Continue finishes another stage, so each one's motion plays. */
const LIVE: readonly End[] = [
  readEnd("stage-end-first"),
  STAGE,
  readEnd("stage-end-trickster"),
  readEnd("stage-end-ahead"),
  readEnd("stage-end-last"),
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
        shot={{ body: <StageEndScreen arrives={turn > 0} buddy={BUDDY} end={end} /> }}
        total={1}
      />
    )
  );
}

export function StageEndSpecimen({ state }: { state: string }) {
  if (state === "live") {
    return <Live />;
  }

  const end = ENDS[state] ?? STAGE;

  return (
    <StageScreen
      current={0}
      shot={{ body: <StageEndScreen arrives={false} buddy={BUDDY} end={end} /> }}
      total={1}
    />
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
