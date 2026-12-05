import { describe, expect, it } from "vitest";
import { getResumableAnswers } from "./answer-draft";

const pick = (itemId: string) => ({ answer: { selectedIndex: 0 }, itemId });
const question = (itemId: string) => ({ format: "multipleChoice", itemId, select: 1 });
const questions = (...ids: string[]) => ids.map((id) => question(id));

describe(getResumableAnswers, () => {
  it("goes on from the saved answers to the run's questions, in order", () => {
    expect(
      getResumableAnswers({
        answers: [pick("a"), pick("b")],
        questions: questions("a", "b", "c", "d"),
      }),
    ).toStrictEqual([pick("a"), pick("b")]);
  });

  it("drops what no longer fits the questions, from the first that differs", () => {
    expect(
      getResumableAnswers({
        answers: [pick("a"), pick("x"), pick("c")],
        questions: questions("a", "b", "c"),
      }),
    ).toStrictEqual([pick("a")]);
  });

  it("asks a question again when its saved answer is another kind's, as a pick an earlier screen saved for an order", () => {
    expect(
      getResumableAnswers({
        answers: [pick("a"), pick("b"), pick("c")],
        questions: [question("a"), { format: "order", itemId: "b" }, question("c"), question("d")],
      }),
    ).toStrictEqual([pick("a")]);
  });

  it("keeps an answer of the question's kind and an \"I don't know yet\" on any kind", () => {
    const answers = [
      { answer: { order: [1, 0, 2, 3] }, itemId: "a" },
      { answer: { dontKnow: true }, itemId: "b" },
      { answer: { matches: [0, 1, 2, 3] }, itemId: "c" },
      { answer: { selectedIndexes: [0, 2] }, itemId: "d" },
    ];

    expect(
      getResumableAnswers({
        answers,
        questions: [
          { format: "order", itemId: "a" },
          { format: "matchPairs", itemId: "b" },
          { format: "matchPairs", itemId: "c" },
          { format: "multipleChoice", itemId: "d", select: "all" },
          question("e"),
        ],
      }),
    ).toStrictEqual(answers);
  });

  it("asks the last question again instead of finishing on its own", () => {
    expect(
      getResumableAnswers({
        answers: [pick("a"), pick("b"), pick("c")],
        questions: questions("a", "b", "c"),
      }),
    ).toStrictEqual([pick("a"), pick("b")]);
  });
});
