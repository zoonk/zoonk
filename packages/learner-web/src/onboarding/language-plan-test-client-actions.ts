import { type LanguageLevelTestView } from "@zoonk/core/language/level-test/level-test-contract";
import { type LanguagePlanTestActions } from "@zoonk/learn/language/level-test/level-test-flow";
import { postToApp } from "../lib/http/post-to-app";
import { decidePlanChangeAction } from "../plan/journey-actions";
import { startLevelTestBankAction } from "./language-level-test-actions";
import {
  finishLevelTestAttemptAction,
  getLevelTestAttemptAction,
  startLevelTestAttemptAction,
} from "./level-test-plan-actions";

export function getLanguagePlanTestActions(goalId: string): LanguagePlanTestActions {
  return {
    answer: (input) =>
      postToApp<LanguageLevelTestView>({
        body: input,
        path: `/api/goals/${encodeURIComponent(goalId)}/language-level-test/answers`,
      }),
    finish: (attemptId) => finishLevelTestAttemptAction(goalId, attemptId),
    get: () => getLevelTestAttemptAction(goalId),
    prepare: () => startLevelTestBankAction(goalId),
    start: () => startLevelTestAttemptAction(goalId),
    undo: (changeId) => decidePlanChangeAction(goalId, { changeId, status: "undone" }),
  };
}
