import { type MistakeDrillKind } from "./mistake-drills";

/** Trap names come only from the selected wrong answer's misconception. */
export function applyDrillRules({
  drill,
  dontKnow = false,
  isCorrect,
  misconception,
}: {
  drill: { kind: MistakeDrillKind } | null;
  dontKnow?: boolean;
  isCorrect: boolean;
  /** The misconception behind the learner's wrong answer, from grading. */
  misconception: string | null;
}): { isCorrect: boolean; trap: string | null } {
  return {
    isCorrect: !dontKnow && isCorrect,
    trap: !dontKnow && !isCorrect && drill?.kind === "spotTheTrap" ? misconception : null,
  };
}
