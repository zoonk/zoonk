import { describe, expect, it } from "vitest";
import { getDetailChanges, withoutReplacedAnswer } from "./onboarding-answer-details";

function answer(
  details: Record<string, unknown>,
  input: Parameters<typeof getDetailChanges>[0]["input"],
) {
  return { ...withoutReplacedAnswer({ details, input }), ...getDetailChanges({ details, input }) };
}

describe("a changed setup answer replaces the one before it", () => {
  it("drops a role field the learner cleared", () => {
    const details = { purpose: "work", role: "Teacher", tasks: "Reports" };

    expect(answer(details, { question: "role", role: "Teacher", tasks: null })).toStrictEqual({
      purpose: "work",
      role: "Teacher",
    });
  });

  it("drops the exam target the learner skipped", () => {
    const details = { examTarget: "score", targetScore: "720" };

    expect(answer(details, { question: "target", target: null })).toStrictEqual({
      examTarget: "score",
    });
  });

  it("keeps the reason picked apart from the words typed with it", () => {
    expect(answer({}, { question: "reason", reason: "other", words: "work" })).toMatchObject({
      reason: "work",
      reasonChoice: "other",
    });
  });
});
