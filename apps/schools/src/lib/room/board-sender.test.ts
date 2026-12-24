import { describe, expect, it } from "vitest";
import { type QuestionWish, getNextStep } from "./board-sender";

const wish: QuestionWish = {
  answer: null,
  answered: 3,
  at: 0,
  isOver: false,
  length: 5,
  of: 26,
  questionId: "a",
  race: null,
  sealed: "sealed",
};

const answer = { bars: [1, 2], right: 1 };

describe("what the class's board is told next", () => {
  it("clears what the last lesson left, once", () => {
    expect(getNextStep("unknown", null)).toStrictEqual({ kind: "nothing" });
    expect(getNextStep(null, null)).toBeNull();
  });

  it("puts the question up before its answer, however late the line is", () => {
    const shown = { ...wish, answer };

    expect(getNextStep("unknown", shown)).toMatchObject({ kind: "question", questionId: "a" });
    expect(getNextStep(wish, shown)).toStrictEqual({ answer, kind: "answer", race: null });
    expect(getNextStep(shown, { ...shown, questionId: "b" })).toMatchObject({ kind: "question" });
  });

  it("says only what changed, and takes the questions down at the end", () => {
    expect(getNextStep(wish, wish)).toBeNull();
    expect(getNextStep(wish, { ...wish, answered: 4 })).toStrictEqual({ kind: "count" });
    expect(getNextStep(wish, { ...wish, isOver: true })).toStrictEqual({ kind: "nothing" });
  });
});
