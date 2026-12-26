import { type MockView } from "@zoonk/core/exams/mocks/mock-contract";
import { describe, expect, it } from "vitest";
import { hasExpiredFinalQuestion } from "./mock-deadline";

/** A section of two questions, 60 seconds each, reopened after `seconds` on its last one. */
function reopened({ answerChanges, seconds }: { answerChanges: number | null; seconds: number }) {
  return {
    current: {
      changedItemIds: [],
      changesLeft: answerChanges,
      drafts: [{ answer: null, durationMs: seconds * 1000, flagged: false, itemId: "last" }],
      questions: [{ itemId: "first" }, { itemId: "last" }],
      resume: 1,
    },
    sections: [
      {
        navigation: { answerChanges, forwardOnly: true, itemSeconds: 60, mustAnswer: false },
        status: "current",
      },
    ],
  } as unknown as MockView;
}

describe(hasExpiredFinalQuestion, () => {
  it("locks the last question once its own time ran out", () => {
    expect(hasExpiredFinalQuestion(reopened({ answerChanges: null, seconds: 60 }))).toBe(true);
    expect(hasExpiredFinalQuestion(reopened({ answerChanges: null, seconds: 59 }))).toBe(false);
  });

  it("leaves a section's review open past that time", () => {
    expect(hasExpiredFinalQuestion(reopened({ answerChanges: 3, seconds: 90 }))).toBe(false);
  });
});
