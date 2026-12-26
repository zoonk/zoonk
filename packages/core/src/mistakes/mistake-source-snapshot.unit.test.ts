import { describe, expect, it } from "vitest";
import { gradeMathAnswer } from "../learner/_utils/math-items";
import { discountMath, discountQuestion } from "../library/items/_test-utils/math-problems";
import { ANY_NUMBER } from "../library/items/_utils/numeric-entry";
import { withRecordedNumbers } from "../library/items/item-math";
import { isSameMistakeQuestion } from "./mistake-replay-identity";
import { matchesMistakeSource, matchesRecordedMathSource } from "./mistake-source-snapshot";

const item = {
  content: {
    context: "The price is in dollars.",
    entry: ANY_NUMBER,
    math: { ...discountMath, unit: "$" },
    otherSolutions: [],
    question: discountQuestion,
  },
  format: "numeric" as const,
  id: "shirt",
  language: "en",
  skillId: "discounts",
};

const math = withRecordedNumbers({
  ...item.content,
  language: item.language,
  values: { discount: 20, price: 1234.08 },
});

const replay = { item, kind: "item" as const, math };

const original = {
  answer: "$900",
  correctAnswer: "$987.26",
  format: "numeric",
  question: "The price is in dollars. A shirt costs 1234.08 and is 20% off. How much do you pay?",
};

describe("numeric mistakes saved before replay payloads", () => {
  it("recovers the recorded draw when grouping and answer precision changed", () => {
    expect(math?.question).toContain("1,234.08");
    expect(matchesRecordedMathSource({ replay, snapshot: original })).toBe(true);
  });

  it.each([
    ["es", "$", "USD 1,234.50", "USD 987.60"],
    ["fr", "$", "1 234,50 $US", "987,60 $US"],
    ["pl", "zł", "zł 1234,5", "987,6 zł"],
    ["tr", "₺", "₺ 1.234,5", "987,6 ₺"],
  ])(
    "in %s, still finds %s money saved as it used to be written",
    (language, unit, price, paid) => {
      const money = {
        ...item,
        content: {
          ...item.content,
          context: `A coat costs ${unit} {price}.`,
          math: { ...discountMath, unit },
          question: `A shirt costs ${unit} {price} and is {discount}% off. How much do you pay?`,
        },
        language,
      };

      const recorded = withRecordedNumbers({
        ...money.content,
        language,
        values: { discount: 20, price: 1234.5 },
      });

      const saved = {
        answer: null,
        correctAnswer: paid,
        format: "numeric",
        question: `A coat costs ${price}. A shirt costs ${price} and is 20% off. How much do you pay?`,
      };

      const source = { item: money, kind: "item" as const, math: recorded };

      expect(matchesMistakeSource({ replay: source, snapshot: saved })).toBe(true);

      expect(
        matchesMistakeSource({
          replay: source,
          snapshot: { ...saved, correctAnswer: paid.replace("987", "988") },
        }),
      ).toBe(false);
    },
  );

  it("keeps an old mock's separate context attached to its question", () => {
    const snapshot = {
      ...original,
      context: item.content.context,
      question: "A shirt costs 1234.08 and is 20% off. How much do you pay?",
    };

    expect(matchesRecordedMathSource({ replay, snapshot })).toBe(true);

    expect(
      matchesRecordedMathSource({ replay, snapshot: { ...snapshot, context: "Use euros." } }),
    ).toBe(false);
  });

  it("does not credit a new draw that used to round to the same text", () => {
    const other = withRecordedNumbers({
      ...item.content,
      language: item.language,
      values: { discount: 20, price: 1234.08001 },
    });

    const answered = { ...replay, math: other };

    expect(matchesMistakeSource({ replay: answered, snapshot: original })).toBe(false);
    expect(isSameMistakeQuestion({ answered, saved: replay })).toBe(false);
  });

  it("requires the question and answer to match the same formatting", () => {
    if (!math) {
      throw new Error("Expected the recorded draw");
    }

    const { snapshot } = gradeMathAnswer({ answer: 900, item, version: math });

    expect(snapshot.correctAnswer).toBe("$987.264");
    expect(matchesRecordedMathSource({ replay, snapshot })).toBe(true);

    expect(
      matchesRecordedMathSource({ replay, snapshot: { ...original, question: snapshot.question } }),
    ).toBe(false);

    expect(
      matchesRecordedMathSource({
        replay,
        snapshot: { ...original, correctAnswer: snapshot.correctAnswer },
      }),
    ).toBe(false);
  });

  it.each([
    { question: original.question.replace("shirt", "coat") },
    { question: original.question.replace("1234.08", "1234.09") },
    { correctAnswer: "$987.27" },
    { context: "Use the new price." },
  ])("rejects a different source with %o", (change) => {
    expect(matchesRecordedMathSource({ replay, snapshot: { ...original, ...change } })).toBe(false);
  });
});
