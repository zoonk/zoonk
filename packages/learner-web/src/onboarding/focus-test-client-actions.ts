import { type FocusTestActions } from "@zoonk/learn/focus-test/focus-test-actions";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { getPlacementAnswer } from "./answer-placement";
import {
  finishPlacementAction,
  getPlacementAction,
  startPlacementSittingAction,
} from "./onboarding-actions";

export function getFocusTestActions(goalId: string): FocusTestActions {
  return {
    answer: getPlacementAnswer(goalId),
    finish: (input) =>
      finishPlacementAction({ ...input, fromScratch: false, goalId, timeZone: getLocalTimeZone() }),
    get: () => getPlacementAction({ goalId }),
    start: (length) =>
      startPlacementSittingAction({ goalId, length, timeZone: getLocalTimeZone() }),
  };
}
