import { describe, expect, it } from "vitest";
import { pickGoalTodayNotice } from "./today-notice";

const empty = {
  exam: null,
  examChoice: null,
  focusTest: null,
  practice: false,
  rebuild: null,
  sourceChange: null,
  uploadRequest: null,
};

describe(pickGoalTodayNotice, () => {
  it.each(["rebuild", "sourceChange", "uploadRequest"] as const)(
    "shows a %s once the exam's result is reported",
    (kind) => {
      expect(pickGoalTodayNotice({ ...empty, exam: { resultReported: true }, [kind]: {} })).toBe(
        kind,
      );
    },
  );

  it("offers practice before a focus test", () => {
    expect(pickGoalTodayNotice({ ...empty, focusTest: {}, practice: true })).toBe("practice");
  });
});
