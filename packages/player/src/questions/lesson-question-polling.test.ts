import { describe, expect, it } from "vitest";
import { hasLessonQuestionPollingBudget } from "./lesson-question-polling";

describe(hasLessonQuestionPollingBudget, () => {
  it("expires while polling is paused", () => {
    expect(hasLessonQuestionPollingBudget({ attempt: 0, elapsedMilliseconds: 59_999 })).toBe(true);
    expect(hasLessonQuestionPollingBudget({ attempt: 0, elapsedMilliseconds: 60_000 })).toBe(false);
  });

  it("stops after the last attempt", () => {
    expect(hasLessonQuestionPollingBudget({ attempt: 7, elapsedMilliseconds: 0 })).toBe(true);
    expect(hasLessonQuestionPollingBudget({ attempt: 8, elapsedMilliseconds: 0 })).toBe(false);
  });
});
