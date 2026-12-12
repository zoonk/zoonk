import { type FocusTestActions } from "@zoonk/learn/focus-test/focus-test-actions";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import {
  answerPlacementAction,
  finishPlacementAction,
  getPlacementAction,
  startPlacementSittingAction,
} from "./onboarding-actions";

export function getFocusTestActions(goalId: string): FocusTestActions {
  return {
    answer: (input) => answerPlacementAction({ ...input, goalId, timeZone: getLocalTimeZone() }),
    finish: (input) =>
      finishPlacementAction({ ...input, fromScratch: false, goalId, timeZone: getLocalTimeZone() }),
    get: () => getPlacementAction({ goalId }),
    start: () => startPlacementSittingAction({ goalId, timeZone: getLocalTimeZone() }),
  };
}
