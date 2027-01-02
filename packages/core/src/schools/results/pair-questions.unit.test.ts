import { describe, expect, it } from "vitest";
import { wheelQuestion } from "../_test-utils/wheel-question";
import { type GivenQuestion } from "../work/assignment-content";
import { pairQuestions } from "./pair-questions";

type Wheel = Extract<GivenQuestion, { format: "multipleChoice" }>;

function makeWheel(more: { question?: string; right?: number } = {}): Wheel {
  const { question = "Which one rolls?", right } = more;
  const wheel = wheelQuestion({ right, skillId: null });

  if (wheel.format !== "multipleChoice") {
    throw new Error("A wheel question has choices.");
  }

  return { ...wheel, content: { ...wheel.content, question } };
}

const first = makeWheel();
const copyOf = (question: Wheel): Wheel => ({ ...question, originalId: first.id });

describe(pairQuestions, () => {
  it("pairs a copied question by the first one's id, whatever order its choices are in", () => {
    const { content, ...copy } = copyOf(makeWheel());
    const again = { ...copy, content: { ...content, options: content.options.toReversed() } };

    expect(pairQuestions({ before: [first], now: [again, makeWheel()] })).toStrictEqual([
      { before: first.id, now: again.id, skillId: null },
    ]);
  });

  it("leaves out one that says something else, has another key or has none", () => {
    const others = [
      copyOf(makeWheel({ question: "Which one flies?" })),
      copyOf(makeWheel({ right: 1 })),
      { ...copyOf(makeWheel()), hasNoKey: true as const },
    ];

    expect(others.flatMap((one) => pairQuestions({ before: [first], now: [one] }))).toStrictEqual(
      [],
    );
  });
});
