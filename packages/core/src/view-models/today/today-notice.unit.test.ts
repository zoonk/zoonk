import { describe, expect, it } from "vitest";
import { pickGoalTodayNotice } from "./today-notice";

const empty = {
  exam: null,
  examChoice: null,
  focusTest: null,
  insight: null,
  practice: false,
  rebuild: null,
  sourceChange: null,
  suggestedGoal: null,
  uploadRequest: null,
};

describe(pickGoalTodayNotice, () => {
  it("shows no notice without an offer", () => {
    expect(pickGoalTodayNotice(empty)).toBeNull();
  });

  it("puts an exam in session ahead of a source change", () => {
    expect(pickGoalTodayNotice({ ...empty, exam: { stage: "examDay" }, sourceChange: {} })).toBe(
      "exam",
    );
  });

  it("offers practice before a focus test", () => {
    expect(pickGoalTodayNotice({ ...empty, focusTest: {}, practice: true })).toBe("practice");
  });
});
