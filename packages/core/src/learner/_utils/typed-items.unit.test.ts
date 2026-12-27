import { describe, expect, it } from "vitest";
import { type TypedItem, isAcceptedWithoutModel, matchesAcceptedAnswer } from "./typed-items";

function itemAccepting(answer: string): TypedItem {
  return {
    content: {
      acceptedAnswers: [answer],
      context: null,
      image: null,
      keyPoints: ["Gives the answer"],
      question: "What did you hear?",
      sampleAnswer: answer,
      visual: null,
    },
    format: "typed",
    id: "item",
    image: null,
    language: "pt",
    skillId: "skill",
  };
}

describe("a typed answer graded by code", () => {
  it("never takes a number a thousand times smaller, whatever language the block practices", () => {
    const item = itemAccepting("1,000");
    const read = (text: string) => isAcceptedWithoutModel({ item, practicedLanguage: "en", text });

    expect(["1", "1,000"].map((text) => matchesAcceptedAnswer({ item, text }))).toStrictEqual([
      false,
      true,
    ]);

    expect(["1", "1,000", "1000"].map((text) => read(text))).toStrictEqual([false, true, true]);
  });

  it("leaves a misspelling to the model, and takes a plain one when there's no model to ask", () => {
    const item = itemAccepting("photosynthesis");
    const last = (text: string) => isAcceptedWithoutModel({ item, practicedLanguage: null, text });

    expect(matchesAcceptedAnswer({ item, text: "photosyntesis" })).toBe(false);
    expect(last("photosyntesis")).toBe(true);
    expect(last("photolysis")).toBe(false);
  });
});
