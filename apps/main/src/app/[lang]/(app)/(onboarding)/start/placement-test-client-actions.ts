import { type PlacementTestActions } from "@zoonk/learn/placement-test/placement-test-actions";
import {
  answerPlacementAction,
  finishPlacementTestAction,
  getPlacementAction,
  startPlacementSittingAction,
} from "@zoonk/learner-web/onboarding/onboarding-actions";
import { decidePlanChangeAction } from "@zoonk/learner-web/plan/journey-actions";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";

export function getPlacementTestActions(goalId: string): PlacementTestActions {
  return {
    answer: (input) => answerPlacementAction({ ...input, goalId, timeZone: getLocalTimeZone() }),
    finish: (input) =>
      finishPlacementTestAction({ ...input, goalId, timeZone: getLocalTimeZone() }),
    get: () => getPlacementAction({ goalId }),
    start: () => startPlacementSittingAction({ goalId, timeZone: getLocalTimeZone() }),
    undo: (changeId) => decidePlanChangeAction(goalId, { changeId, status: "undone" }),
  };
}
