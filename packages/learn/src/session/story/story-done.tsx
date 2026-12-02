"use client";

import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { BEAT_MS } from "@zoonk/ui/lib/motion";
import { formatDuration } from "@zoonk/utils/duration";
import { useExtracted, useFormatter } from "next-intl";
import { Readout } from "../../_components/finish-readout";
import { StageObject, StageReadouts, StageTitle } from "../../_components/stage";
import {
  type AnswerMark,
  AnswerMarks,
  BrainPowerCount,
  FixedMarks,
} from "../../_components/stage-readouts";
import { useAppLocale } from "../../_utils/locale";
import { BuddyArt } from "../../buddies/buddy-art";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import { type StoryBeat } from "./story-beats";

type Beat<Kind extends StoryBeat["kind"]> = Extract<StoryBeat, { kind: Kind }>;

export const STORY_BUDDY_CLASS =
  "[--buddy-height:--spacing(60)] lg:[--buddy-height:--spacing(72)] [@media(height<36em)]:[--buddy-height:--spacing(28)]";

const SECONDS_PER_MINUTE = 60;
const KIND_SHARE = 0.5;

type DoneFacts = {
  brainPower: number;
  correct: number;
  marks?: readonly ("partial" | "right" | "wrong")[];
  mistakesFixed?: number;
  netScore: number | null;
  seconds: number | null;
  taskKind: Beat<"done">["taskKind"];
  total: number;
};

function useDoneTitle({
  taskKind,
  testedOut,
}: {
  taskKind: DoneFacts["taskKind"];
  testedOut: boolean;
}) {
  const t = useExtracted();

  switch (taskKind) {
    case "learn":
      return testedOut ? t("You already knew this") : t("Lesson complete");
    case "review":
      return t("Review complete");
    case "practice":
      return t("Practice complete");
    case "produce":
      return t("Writing complete");
    case "checkpoint":
      return t("Challenge complete");
    default:
      return taskKind satisfies never;
  }
}

/** In the order given when the result has it; otherwise the right ones first, as a meter. */
function getAnswerMarks({ correct, marks, total }: DoneFacts): AnswerMark[] {
  if (marks && marks.length > 0) {
    return marks.map((mark) => (mark === "partial" ? "almost" : mark));
  }

  return Array.from({ length: total }, (_, index) => (index < correct ? "right" : "wrong"));
}

function AnswersReadout({ arrives, facts }: { arrives: boolean; facts: DoneFacts }) {
  const t = useExtracted();
  const format = useFormatter();
  const fixed = facts.mistakesFixed ?? 0;

  if (fixed > 0) {
    return (
      <Readout
        label={t("{count, plural, one {# mistake fixed} other {# mistakes fixed}}", {
          count: fixed,
        })}
        size="stage"
      >
        <FixedMarks count={fixed} />
      </Readout>
    );
  }

  if (facts.netScore !== null) {
    return (
      <Readout
        label={t({
          description: "Under a number: a swipe round's score, its right answers minus its wrong.",
          message: "score",
        })}
        size="stage"
      >
        {format.number(facts.netScore)}
      </Readout>
    );
  }

  if (facts.total === 0) {
    return null;
  }

  return (
    <Readout
      label={t("{correct} of {total} right", {
        correct: format.number(facts.correct),
        total: format.number(facts.total),
      })}
      size="stage"
    >
      <AnswerMarks arrives={arrives} delayMs={BEAT_MS} marks={getAnswerMarks(facts)} />
    </Readout>
  );
}

function TimeReadout({ seconds }: { seconds: number }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const minutes = Math.max(1, Math.round(seconds / SECONDS_PER_MINUTE));

  return (
    <Readout
      label={t({
        description: 'Under a duration such as "6 min": how long the task just finished took.',
        message: "time",
      })}
      size="stage"
    >
      <BigQuantity>
        {formatDuration({ locale, totalSeconds: minutes * SECONDS_PER_MINUTE })}
      </BigQuantity>
    </Readout>
  );
}

function BrainPowerReadout({ arrives, points }: { arrives: boolean; points: number }) {
  const t = useExtracted();
  const format = useFormatter();

  return (
    <Readout label={t("Brain Power")} size="stage">
      {arrives ? (
        <BrainPowerCount points={points} />
      ) : (
        <span className="text-brain-text">{`+${format.number(points)}`}</span>
      )}
    </Readout>
  );
}

/** A hard run gets the kind face: the buddy never cheers at a result the learner didn't enjoy. */
function getDoneFace({ correct, total }: DoneFacts): "happy" | "kind" {
  return total > 0 && correct / total < KIND_SHARE ? "kind" : "happy";
}

export function DoneScreen({
  arrives,
  buddy,
  facts,
  testedOut,
}: {
  arrives: boolean;
  buddy: LearnBuddy | null;
  facts: DoneFacts;
  testedOut: boolean;
}) {
  const title = useDoneTitle({ taskKind: facts.taskKind, testedOut });
  const face = getDoneFace(facts);

  return (
    <>
      <StageObject>
        <BuddyArt
          buddy={buddy}
          className={STORY_BUDDY_CLASS}
          expression={face}
          fit="ink"
          reaction={arrives && face === "happy" ? { act: "cheer", delayMs: 0 } : undefined}
        />
      </StageObject>
      <StageTitle>{title}</StageTitle>
      <StageReadouts>
        {facts.brainPower > 0 && <BrainPowerReadout arrives={arrives} points={facts.brainPower} />}
        <AnswersReadout arrives={arrives} facts={facts} />
        {facts.seconds !== null && facts.seconds > 0 && <TimeReadout seconds={facts.seconds} />}
      </StageReadouts>
    </>
  );
}

/** A duel's result, drawn as a finished challenge until it has a screen of its own. */
export function DuelOutcomeScreen({
  arrives,
  beat,
  buddy,
}: {
  arrives: boolean;
  beat: Beat<"duelOutcome">;
  buddy: LearnBuddy | null;
}) {
  return (
    <DoneScreen
      arrives={arrives}
      buddy={buddy}
      facts={{
        brainPower: beat.brainPower,
        correct: beat.correct,
        netScore: null,
        seconds: beat.seconds,
        taskKind: "checkpoint",
        total: beat.answered,
      }}
      testedOut={false}
    />
  );
}
