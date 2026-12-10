import { describe, expect, it } from "vitest";
import { NEW_FOCUS_TEST_RECORD } from "./focus-test-state";
import { readTodayFocusTest } from "./focus-test-summary";

const SUMMARY = {
  asked: 0,
  complete: false,
  offerQuestions: 15,
  paceMs: 60_000,
  quick: 24,
  suggested: [],
  total: 24,
  unasked: 24,
};

function examGoal(focusTest: object | null, details: object = {}) {
  return {
    createdAt: new Date("2030-03-01T12:00:00Z"),
    details: { answered: ["target", "level"], ...details, ...(focusTest && { focusTest }) },
    kind: "exam" as const,
  };
}

const DAY_THREE = { localDate: new Date("2030-03-04T00:00:00Z"), timeZone: "UTC" };

describe(readTodayFocusTest, () => {
  const untouched = { ...NEW_FOCUS_TEST_RECORD, summary: SUMMARY };

  it("suggests the test in the first week of a plan that hasn't started it", () => {
    expect(readTodayFocusTest({ ...DAY_THREE, goal: examGoal(untouched) })).toStrictEqual({
      minutes: 6,
    });
  });

  it.each([
    ["the first week is over", { ...DAY_THREE, localDate: new Date("2030-03-08") }, untouched, {}],
    [
      "the learner dismissed it",
      DAY_THREE,
      { ...untouched, dismissedAt: "2030-03-02T10:00:00Z" },
      {},
    ],
    ["the test started", DAY_THREE, { ...untouched, startedAt: "2030-03-02T10:00:00Z" }, {}],
    ["there is one subject", DAY_THREE, { ...untouched, summary: { ...SUMMARY, total: 1 } }, {}],
    [
      "nothing can be asked",
      DAY_THREE,
      { ...untouched, summary: { ...SUMMARY, offerQuestions: null } },
      {},
    ],
    ["nothing was kept on the goal yet", DAY_THREE, null, {}],
  ])("says nothing when %s", (_, day, focusTest, details) => {
    expect(readTodayFocusTest({ ...day, goal: examGoal(focusTest, details) })).toBeNull();
  });

  it("says nothing for a goal that isn't an exam", () => {
    const goal = { ...examGoal(untouched), kind: "learn" as const };

    expect(readTodayFocusTest({ ...DAY_THREE, goal })).toBeNull();
  });
});
