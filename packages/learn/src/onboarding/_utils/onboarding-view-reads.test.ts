import { describe, expect, it } from "vitest";
import {
  readExamTargetAnswer,
  readFollowUpAnswers,
  readReason,
  readRole,
} from "./onboarding-view-reads";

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

  it("brings back the role field the purpose asked for", () => {
    const saved = { role: "Teacher", targetPosition: "Data analyst", tasks: "Reports" };

    expect(readRole({ ...saved, purpose: "careerChange" })).toStrictEqual({
      role: "Teacher",
      second: "Data analyst",
    });

    expect(readRole({ ...saved, purpose: "work" })).toStrictEqual({
      role: "Teacher",
      second: "Reports",
    });
  });

  it("brings back the target from the field its exam asks for", () => {
    expect(readExamTargetAnswer({ examTarget: "score", targetScore: "Band 7" })).toBe("Band 7");
    expect(readExamTargetAnswer({ targetNote: "Medicine" })).toBe("Medicine");
  });

  it("brings back each follow-up answer beside its own question", () => {
    const details = {
      followUps: [
        { answer: null, question: "A?" },
        { answer: "Yes", question: "B?" },
      ],
    };

    expect(readFollowUpAnswers(details, ["A?", "B?"])).toStrictEqual(["", "Yes"]);
  });
});
