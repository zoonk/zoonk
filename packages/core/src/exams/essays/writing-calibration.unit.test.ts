import { getWritingGrader } from "@zoonk/ai/tasks/grading/grade-essay";
import { getWritingKeyWriter } from "@zoonk/ai/tasks/items/write-writing-prompt";
import { describe, expect, it } from "vitest";
import { writingCalibration } from "./_utils/writing-calibration";

describe("writing calibration", () => {
  it("reads the generated calibration with the model and prompt revisions used today", () => {
    expect(writingCalibration?.grader).toStrictEqual(getWritingGrader());
    expect(writingCalibration?.writer).toStrictEqual(getWritingKeyWriter());
  });
});
