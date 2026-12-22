import { type LanguagePlanTestActions } from "@zoonk/learn/language/level-test/level-test-flow";
import { decidePlanChangeAction } from "@zoonk/learner-web/plan/journey-actions";
import {
  finishLevelTestAttemptAction,
  getLevelTestAttemptAction,
  startLevelTestAttemptAction,
} from "../level-test/level-test-plan-actions";
import { answerLevelTestAction, startLevelTestBankAction } from "./language-level-test-actions";

export function getLanguagePlanTestActions(goalId: string): LanguagePlanTestActions {
  return {
    answer: (input) => answerLevelTestAction(goalId, input),
    finish: (attemptId) => finishLevelTestAttemptAction(goalId, attemptId),
    get: () => getLevelTestAttemptAction(goalId),
    prepare: () => startLevelTestBankAction(goalId),
    start: () => startLevelTestAttemptAction(goalId),
    undo: (changeId) => decidePlanChangeAction(goalId, { changeId, status: "undone" }),
  };
}
