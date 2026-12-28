"use client";

import { StageKicker, StageLabel, StageObject, StageTitle } from "@zoonk/learn/_components/stage";
import { type LineStop, StopsLine } from "@zoonk/learn/_components/stops-line";
import { useState } from "react";
import { StageScreen, type StageShot } from "./stage-screen";

const KINDS = ["review", "lesson", "lesson", "review", "challenge"] as const;

const MANY_KINDS = [
  "review",
  "lesson",
  "lesson",
  "challenge",
  "lesson",
  "review",
  "lesson",
  "mock",
  "lesson",
  "challenge",
  "lesson",
  "review",
] as const;

type Kind = Exclude<LineStop["kind"], "flag">;

function getState(index: number, next: number) {
  if (index === next) {
    return "next";
  }

  return index < next ? "done" : "later";
}

function getStops(kinds: readonly Kind[], next: number): LineStop[] {
  return kinds.map((kind, index) => ({ kind, state: getState(index, next) }));
}

const WORDS = {
  challenge: { chip: "Challenge", sentence: null, title: "Scientific notation" },
  lesson: {
    chip: "Lesson",
    sentence: "Write the size of an atom and the distance to the Sun in a few characters.",
    title: "Writing very big and very small numbers",
  },
  review: { chip: "Review", sentence: null, title: "Inside the atom" },
} as const;

function getWords(kind: Kind) {
  if (kind === "challenge" || kind === "review") {
    return WORDS[kind];
  }

  return WORDS.lesson;
}

function Next({
  arrives = false,
  kinds = KINDS,
  next,
  onward,
  state = "ready",
  stops = getStops(kinds, next),
}: {
  arrives?: boolean;
  kinds?: readonly Kind[];
  next: number;
  onward?: boolean;
  state?: "ready" | "waiting";
  stops?: readonly LineStop[];
}) {
  const words = getWords(kinds[next] ?? "lesson");

  return (
    <>
      <StageObject>
        <StopsLine
          arrives={arrives}
          label={`${next} of ${stops.length} done`}
          onward={onward}
          state={state}
          stops={stops}
        />
      </StageObject>
      <StageKicker>{words.chip}</StageKicker>
      <StageTitle>{words.title}</StageTitle>
      {state === "ready" && words.sentence && <StageLabel>{words.sentence}</StageLabel>}
      {state === "waiting" && <StageLabel>Writing your lesson</StageLabel>}
    </>
  );
}

const LESSON_NEXT = 2;
const REVIEW_NEXT = 3;
const LAST_NEXT = 4;
const MANY_NEXT = 7;

const MARKS: readonly LineStop[] = [
  { kind: "lesson", state: "done" },
  { kind: "lesson", state: "known" },
  { kind: "lesson", state: "skipped" },
  { kind: "challenge", state: "next" },
];

const SHOTS: Readonly<Record<string, StageShot>> = {
  first: { action: "Start", align: "start", body: <Next next={0} /> },
  last: { action: "Start", align: "start", body: <Next next={LAST_NEXT} /> },
  lesson: { action: "Start", align: "start", body: <Next next={LESSON_NEXT} /> },
  many: { action: "Start", align: "start", body: <Next kinds={MANY_KINDS} next={MANY_NEXT} /> },
  marks: {
    action: "Start",
    align: "start",
    body: <Next kinds={["lesson", "lesson", "lesson", "challenge"]} next={3} stops={MARKS} />,
  },
  onward: {
    action: "Start",
    align: "start",
    body: <Next kinds={["lesson", "lesson", "lesson"]} next={0} onward />,
  },
  review: { action: "Start", align: "start", body: <Next next={REVIEW_NEXT} /> },
  waiting: {
    action: "Review now",
    align: "start",
    body: <Next next={LESSON_NEXT} state="waiting" />,
  },
};

/** Each Start moves the line on, so the one beat plays: the check lands and the track fills. */
function Live() {
  const [next, setNext] = useState(1);

  return (
    <StageScreen
      current={1}
      key={next}
      onContinue={() => setNext(next === KINDS.length - 1 ? 1 : next + 1)}
      shot={{ action: "Start", align: "start", body: <Next arrives next={next} /> }}
      total={2}
    />
  );
}

export function StopsSpecimen({ state }: { state: string }) {
  if (state === "live") {
    return <Live />;
  }

  const shot = SHOTS[state] ?? SHOTS.lesson;

  return shot ? <StageScreen current={1} shot={shot} total={2} /> : null;
}
