"use client";

import { isTricksterDuel } from "@zoonk/core/sessions/brain-power";
import { type TaskSegment } from "../_components/task-header";
import { useCheckpointScreen } from "./checkpoint-context";
import { getCurrentQuestion, getDuelScore } from "./checkpoint-duel-state";
import { type DuelBeat } from "./trickster-shield";

/** A phase's fight or the week's: the Trickster's. An older weekly question set has no duel. */
export function useIsDuel(): boolean {
  const { checkpoint } = useCheckpointScreen();
  return isTricksterDuel(checkpoint);
}

/**
 * The fight's two counts: his shield's plates, one broken per right answer, and the misses that
 * lose it. `beat` is what the answer on screen just did.
 */
export function useDuelCount() {
  const { checkpoint, duel } = useCheckpointScreen();
  const { feedback, streak } = duel.state;
  const score = getDuelScore({ checkpoint, state: duel.state });
  const plates = checkpoint.passMark;
  const chances = score.questions - plates + 1;
  const broken = Math.min(score.correct, plates);
  const misses = Math.min(score.answered - score.correct, chances);
  const hit: DuelBeat = "hit";
  const block: DuelBeat = "block";

  return {
    beat: feedback && (feedback.isCorrect ? hit : block),
    broken,
    chances,
    decision: score.decision,
    misses,
    plates,
    streak,
  };
}

/**
 * Where the learner is among the duel's questions, and each one's mark for a header that draws
 * them. An answered question whose content was removed since keeps its place at the start.
 */
export function useDuelQuestions() {
  const { checkpoint, duel } = useCheckpointScreen();
  const score = getDuelScore({ checkpoint, state: duel.state });
  const question = getCurrentQuestion({ checkpoint, state: duel.state });

  const visibleIds = new Set(checkpoint.questions.map((candidate) => candidate.itemId));
  const removedVerdicts = Object.entries(duel.state.verdicts).filter(([id]) => !visibleIds.has(id));

  const position = question
    ? removedVerdicts.length +
      checkpoint.questions.findIndex((candidate) => candidate.itemId === question.itemId)
    : score.answered - 1;

  const visibleSegments = checkpoint.questions.map((candidate, index): TaskSegment => {
    const verdict = duel.state.verdicts[candidate.itemId];

    if (verdict !== undefined) {
      return verdict ? "right" : "wrong";
    }

    return index + removedVerdicts.length === position ? "current" : "ahead";
  });

  const segments: TaskSegment[] = [
    ...removedVerdicts.map(([, correct]): TaskSegment => (correct ? "right" : "wrong")),
    ...visibleSegments,
  ];

  return { position, question, score, segments, total: score.questions };
}
