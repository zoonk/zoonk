import { describe, expect, it } from "vitest";
import { pickGoalTodayNotice } from "./today-notice";

const empty = {
  exam: null,
  examChoice: null,
  focusTest: null,
  insight: null,
  practice: false,
  profileQuestion: null,
  rebuild: null,
  sourceChange: null,
  uploadRequest: null,
};

describe(pickGoalTodayNotice, () => {
  it("shows no notice without an offer", () => {
    expect(pickGoalTodayNotice(empty)).toBeNull();
  });

  it("puts an exam in session ahead of everything else", () => {
    expect(
      pickGoalTodayNotice({
        ...empty,
        exam: { stage: "examDay" },
        profileQuestion: "work",
        sourceChange: {},
      }),
    ).toBe("exam");
  });

  it("offers practice before a focus test", () => {
    expect(pickGoalTodayNotice({ ...empty, focusTest: {}, practice: true })).toBe("practice");
  });
});
