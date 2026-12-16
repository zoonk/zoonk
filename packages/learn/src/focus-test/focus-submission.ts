import { placementAnswerInputSchema } from "@zoonk/core/learner/placement/placement-contract";
import { deviceStorage } from "../_utils/device-storage";
import { useDeviceSubmission } from "../_utils/use-device-submission";
import { type PlacementAnswer } from "../onboarding/onboarding-actions";
import { type QuestionPhase } from "./focus-test-phase";

const submission = placementAnswerInputSchema.pick({ answer: true, durationMs: true });

export type FocusSubmission = { answer: PlacementAnswer; durationMs: number } | { stop: number };

function key(phase: QuestionPhase) {
  return `focus.unsent.${phase.sitting.id}.${phase.question.itemId}`;
}

export function useSubmission(phase: QuestionPhase): FocusSubmission | null {
  const stored = useDeviceSubmission(key(phase));

  if (stored && typeof stored === "object" && "stop" in stored) {
    return stored.stop === phase.sitting.answered ? { stop: stored.stop } : null;
  }

  return submission.safeParse(stored).data ?? null;
}

export function keepSubmission(phase: QuestionPhase, value: FocusSubmission) {
  deviceStorage.set(key(phase), JSON.stringify(value));
}

export function dropSubmission(phase: QuestionPhase) {
  deviceStorage.remove(key(phase));
}
