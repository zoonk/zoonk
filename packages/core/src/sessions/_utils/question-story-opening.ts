import { type StudySessionBlock } from "@zoonk/db";
import { type CheckpointOutcome } from "../../checkpoints/_utils/checkpoint-outcome";
import { readBlockPayload } from "../block-payload";
import { isTricksterDuel } from "../brain-power";
import { type StoryFacts, doneBeat } from "../story-facts";

export function getQuestionStoryOpening({
  block,
  brainPower,
  checkpoint,
  correct,
  netScore,
  seconds,
  total,
}: {
  block: StudySessionBlock;
  brainPower: number;
  checkpoint: CheckpointOutcome | null;
  correct: number;
  netScore: number | null;
  seconds: number;
  total: number;
}): StoryFacts["opening"] {
  const storySeconds = readBlockPayload(block).timing || block.startedAt ? seconds : null;

  return checkpoint && isTricksterDuel(checkpoint)
    ? {
        answered: checkpoint.total,
        badgeId: null,
        brainPower,
        correct: checkpoint.correct,
        id: `duelOutcome:${block.id}`,
        kind: "duelOutcome",
        outcome: checkpoint.passed ? "won" : "lost",
        passMark: checkpoint.passMark,
        seconds: storySeconds,
      }
    : doneBeat({
        brainPower,
        completionId: block.id,
        correct,
        netScore,
        seconds: storySeconds,
        taskKind: block.kind,
        total,
      });
}
