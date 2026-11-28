import { decidePlanChangeAction } from "@/app/[lang]/(app)/(learn)/plan/journey-actions";
import { type LanguagePlanTestActions } from "@zoonk/learn/language/level-test/level-test-flow";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import {
  answerLevelTestOutAction,
  finishLevelTestAttemptAction,
  finishLevelTestOutAction,
  getLevelTestAttemptAction,
  getLevelTestOutAction,
  startLevelTestAttemptAction,
  startLevelTestOutAction,
} from "../level-test/level-test-plan-actions";
import {
  answerLevelTestAction,
  speakLevelTestAction,
  startLevelTestBankAction,
} from "./language-level-test-actions";

export function getLanguagePlanTestActions({
  goalId,
  walkTopics,
}: {
  goalId: string;
  walkTopics: () => Promise<boolean>;
}): LanguagePlanTestActions {
  return {
    answer: (input) => answerLevelTestAction(goalId, input),
    finish: (attemptId) => finishLevelTestAttemptAction(goalId, attemptId),
    get: () => getLevelTestAttemptAction(goalId),
    prepare: () => startLevelTestBankAction(goalId),
    speak: (audio) => {
      const form = new FormData();
      form.set("audio", audio);
      return speakLevelTestAction(goalId, form);
    },
    start: (length) => startLevelTestAttemptAction(goalId, length),
    testOut: {
      answer: (input) =>
        answerLevelTestOutAction(goalId, { ...input, timeZone: getLocalTimeZone() }),
      finish: (attemptId) => finishLevelTestOutAction(goalId, attemptId),
      get: (attemptId) => getLevelTestOutAction(goalId, attemptId),
      start: (level) => startLevelTestOutAction(goalId, level),
    },
    undo: (changeId) => decidePlanChangeAction(goalId, { changeId, status: "undone" }),
    walkTopics,
  };
}
