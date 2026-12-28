import {
  type FocusTestLengthOffer,
  type FocusTestSitting,
  type FocusTestView,
} from "@zoonk/core/learner/placement/focus-test-contract";
import { type TrueFalseLabels } from "@zoonk/core/library/exams/true-false-labels";
import { type PlacementOutcome, type PlacementQuestion } from "../onboarding/onboarding-actions";
import { type PlacementQuestionWait } from "../onboarding/steps/use-placement-question-poll";

export type QuestionPhase = {
  failures: number;
  kind: "question";
  question: PlacementQuestion;
  sitting: FocusTestSitting;
  trueFalseLabels: TrueFalseLabels;
};

export type FocusTestPhase =
  | QuestionPhase
  /** `ended`: the open sitting asks nothing more and isn't closed yet. */
  | { kind: "ended"; sitting: FocusTestSitting }
  | { kind: "loadFailed" }
  | { kind: "loading" }
  | { kind: "unavailable" }
  /**
   * `answered`: the learner has test answers, so leaving the wait uses them.
   * `startFailed`: the questions came but the test couldn't start, so the wait offers "Try again".
   */
  | (PlacementQuestionWait & {
      answered: boolean;
      sitting?: FocusTestSitting;
      buildFailed?: boolean;
      startFailed?: true;
    })
  | { focusTest: FocusTestView; kind: "invitation"; offers: FocusTestLengthOffer[] }
  | { focusTest: FocusTestView; kind: "checkpoint" };

/** Null when there's no result to show and nothing to offer. */
function toRestingPhase(focusTest: FocusTestView): FocusTestPhase | null {
  if (focusTest.checkpoint) {
    return { focusTest, kind: "checkpoint" };
  }

  return focusTest.offers.length > 0
    ? { focusTest, kind: "invitation", offers: focusTest.offers }
    : null;
}

/**
 * `opening` is a page load, which shows the test's result or its offer while questions are still
 * being written, instead of a wait the learner didn't ask for. An open sitting goes on at its next
 * question. A test with no result and nothing to ask is `unavailable`, and a read that failed is
 * `loadFailed`.
 */
export function toFocusTestPhase({
  opening,
  outcome,
}: {
  opening: boolean;
  outcome: PlacementOutcome;
}): FocusTestPhase {
  if (outcome.status === "failed") {
    return { kind: "loadFailed" };
  }

  if (outcome.status === "unavailable") {
    return { kind: "unavailable" };
  }

  if (outcome.status !== "ready") {
    const { focusTest } = outcome;

    const resting =
      opening && outcome.status === "notReady" && focusTest && !focusTest.sitting
        ? toRestingPhase(focusTest)
        : null;

    return (
      resting ?? {
        answered: Boolean(focusTest?.checkpoint),
        ...(focusTest?.sitting && { sitting: focusTest.sitting }),
        ...(outcome.status === "generationFailed" && { buildFailed: true }),
        kind: "waiting",
      }
    );
  }

  const { focusTest, next } = outcome;

  if (!focusTest) {
    return { kind: "unavailable" };
  }

  const { sitting } = focusTest;

  if (!sitting) {
    return toRestingPhase(focusTest) ?? { kind: "unavailable" };
  }

  if (!next) {
    return { kind: "ended", sitting };
  }

  return {
    failures: 0,
    kind: "question",
    question: next,
    sitting,
    trueFalseLabels: outcome.trueFalseLabels,
  };
}
