import { toJson } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { NEW_FOCUS_TEST_RECORD } from "./focus-test-state";
import { readTodayFocusTest } from "./focus-test-summary";

const SUMMARY = {
  asked: 0,
  complete: false,
  offerQuestions: 15,
  quick: 24,
  suggested: [],
  total: 24,
  unasked: 24,
};

function examGoal(focusTest: object | null) {
  return {
    details: toJson({ answered: ["target", "level"], ...(focusTest && { focusTest }) }),
    kind: "exam" as const,
  };
}

describe(readTodayFocusTest, () => {
  const untouched = { ...NEW_FOCUS_TEST_RECORD, summary: SUMMARY };

  it("suggests the test's first sitting before the goal's first set is finished", () => {
    expect(
      readTodayFocusTest({ firstBlockFinished: false, goal: examGoal(untouched) }),
    ).toStrictEqual({ minutes: 3 });
  });

  it.each([
    ["the first set is finished", true, untouched],
    ["the learner dismissed it", false, { ...untouched, dismissedAt: "2030-03-02T10:00:00Z" }],
    ["the test started", false, { ...untouched, startedAt: "2030-03-02T10:00:00Z" }],
    ["there is one subject", false, { ...untouched, summary: { ...SUMMARY, total: 1 } }],
    [
      "nothing can be asked",
      false,
      { ...untouched, summary: { ...SUMMARY, offerQuestions: null } },
    ],
    ["nothing was kept on the goal yet", false, null],
  ])("says nothing when %s", (_, firstBlockFinished, focusTest) => {
    expect(readTodayFocusTest({ firstBlockFinished, goal: examGoal(focusTest) })).toBeNull();
  });

  it("says nothing for a goal that isn't an exam", () => {
    const goal = { ...examGoal(untouched), kind: "learn" as const };

    expect(readTodayFocusTest({ firstBlockFinished: false, goal })).toBeNull();
  });
});
