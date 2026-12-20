import { describe, expect, it } from "vitest";
import { readExamTargetAnswer, readReason } from "./onboarding-view-reads";

describe("answers a reopened setup question shows from the goal", () => {
  it("brings back the reason picked, and the words typed with it", () => {
    expect(readReason({ reason: "travel", reasonChoice: "travel" })).toStrictEqual({
      reason: "travel",
      words: "",
    });

    expect(readReason({ reason: "work", reasonChoice: "other" })).toStrictEqual({
      reason: "other",
      words: "work",
    });

    expect(readReason({})).toStrictEqual({ reason: null, words: "" });
  });

  it("brings back the target from the field its exam asks for", () => {
    expect(readExamTargetAnswer({ examTarget: "score", targetScore: "Band 7" })).toBe("Band 7");
    expect(readExamTargetAnswer({ targetNote: "Medicine" })).toBe("Medicine");
  });
});
