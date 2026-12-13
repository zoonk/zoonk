"use client";

import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { StageKicker, StageLabel, StageObject, StageTitle } from "@zoonk/learn/_components/stage";
import { type LineStop, type NextStopState, StopsLine } from "@zoonk/learn/_components/stops-line";
import { RotateCcwIcon } from "lucide-react";
import { useState } from "react";
import { StageScreen, type StageShot } from "./stage-screen";

const KINDS = ["review", "lesson", "lesson", "review", "practice"] as const;

const MANY_KINDS = [
  "review",
  "lesson",
  "lesson",
  "practice",
  "lesson",
  "review",
  "lesson",
  "mock",
  "lesson",
  "practice",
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
  lesson: {
    chip: "Lesson",
    minutes: "5 min",
    sentence: "Write the size of an atom and the distance to the Sun in a few characters.",
    title: "Writing very big and very small numbers",
  },
  practice: { chip: "Practice", minutes: "6 min", sentence: null, title: "Scientific notation" },
  review: { chip: "Review", minutes: "4 min", sentence: null, title: "Inside the atom" },
} as const;

function getWords(kind: Kind) {
  if (kind === "practice" || kind === "review") {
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
  state?: NextStopState;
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
      {state !== "locked" && <StageKicker detail={words.minutes}>{words.chip}</StageKicker>}
      <StageTitle>{state === "locked" ? "No more new lessons today" : words.title}</StageTitle>
      {state === "ready" && words.sentence && <StageLabel>{words.sentence}</StageLabel>}
      {state === "waiting" && <StageLabel>Writing your lesson</StageLabel>}
      {state === "failed" && <StageLabel>This lesson didn&apos;t finish writing.</StageLabel>}
      {state === "locked" && (
        <div className="row-start-5 mt-3 flex flex-col gap-6">
          <p className="text-muted-foreground text-base leading-6">More tomorrow.</p>
          <ListGroup>
            <ListRowButton>
              <ListRowIcon>
                <RotateCcwIcon aria-hidden="true" />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>Review</ListRowTitle>
              </ListRowContent>
              <ListRowTrailing>4 min</ListRowTrailing>
            </ListRowButton>
          </ListGroup>
        </div>
      )}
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
  { kind: "practice", state: "next" },
];

const SHOTS: Readonly<Record<string, StageShot>> = {
  failed: { action: "Try again", align: "start", body: <Next next={LESSON_NEXT} state="failed" /> },
  first: { action: "Start", align: "start", body: <Next next={0} /> },
  last: { action: "Start", align: "start", body: <Next next={LAST_NEXT} /> },
  lesson: { action: "Start", align: "start", body: <Next next={LESSON_NEXT} /> },
  locked: { action: "Subscribe", align: "start", body: <Next next={LESSON_NEXT} state="locked" /> },
  many: { action: "Start", align: "start", body: <Next kinds={MANY_KINDS} next={MANY_NEXT} /> },
  marks: {
    action: "Start",
    align: "start",
    body: <Next kinds={["lesson", "lesson", "lesson", "practice"]} next={3} stops={MARKS} />,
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
