"use client";

import { BEAT_MS } from "@zoonk/ui/lib/motion";
import { useExtracted, useFormatter } from "next-intl";
import { Readout } from "../../_components/finish-readout";
import { StageObject, StageReadouts, StageTitle } from "../../_components/stage";
import {
  type AnswerMark,
  AnswerMarks,
  FixedMarks,
  StageBrainPower,
} from "../../_components/stage-readouts";
import { BuddyArt } from "../../buddies/buddy-art";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import { type StoryBeat } from "./story-beats";

type Beat<Kind extends StoryBeat["kind"]> = Extract<StoryBeat, { kind: Kind }>;

export const STORY_BUDDY_CLASS =
  "[--buddy-height:min(65cqw,15rem)] lg:[--buddy-height:--spacing(72)] [@media(height<36em)]:[--buddy-height:--spacing(28)]";

type DoneFacts = {
  brainPower: number;
  correct: number;
  marks?: readonly ("partial" | "right" | "wrong")[];
  mistakesFixed?: number;
  netScore: number | null;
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

  const score = { correct: format.number(facts.correct), total: format.number(facts.total) };

  return (
    <Readout
      label={
        facts.taskKind === "learn" && facts.mistakesFixed !== undefined
          ? t("{correct} of {total} right on the first try", score)
          : t("{correct} of {total} right", score)
      }
      size="stage"
    >
      <AnswerMarks arrives={arrives} delayMs={BEAT_MS} marks={getAnswerMarks(facts)} />
    </Readout>
  );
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
  const t = useExtracted();
  const fixed = facts.mistakesFixed ?? 0;
  const title = useDoneTitle({ taskKind: facts.taskKind, testedOut });

  return (
    <>
      <StageObject>
        <BuddyArt
          buddy={buddy}
          className={STORY_BUDDY_CLASS}
          expression="happy"
          fit="ink"
          reaction={arrives ? { act: "cheer", delayMs: 0 } : undefined}
        />
      </StageObject>
      <StageTitle>{title}</StageTitle>
      <StageReadouts>
        {facts.brainPower > 0 && <StageBrainPower arrives={arrives} points={facts.brainPower} />}
        <AnswersReadout arrives={arrives} facts={facts} />
        {fixed > 0 && (
          <Readout
            label={t("{count, plural, one {# mistake fixed} other {# mistakes fixed}}", {
              count: fixed,
            })}
            size="stage"
          >
            <FixedMarks count={fixed} />
          </Readout>
        )}
      </StageReadouts>
    </>
  );
}
