import { describe, expect, it } from "vitest";
import { goalUnderstandingInputSchema, onboardingAnswerInputSchema } from "./onboarding-contract";

describe("a goal sent to be read", () => {
  it("takes words alone, as clients before material sent them", () => {
    expect(
      goalUnderstandingInputSchema.safeParse({ goal: "physics", language: "en" }).success,
    ).toBe(true);
  });

  it("admits regional app locales and refuses unsupported goal languages", () => {
    expect(
      ["pt-BR", "ru"].map(
        (language) => goalUnderstandingInputSchema.safeParse({ goal: "physics", language }).success,
      ),
    ).toStrictEqual([true, false]);
  });

  it("refuses an intent without material", () => {
    const sent = [
      { goal: "test on Friday", language: "en", materialIntent: "exam" },
      { goal: "test on Friday", language: "en", materialIntent: "exam", sourceIds: [] },
    ];

    expect(
      sent.map((input) => goalUnderstandingInputSchema.safeParse(input).success),
    ).toStrictEqual([false, false]);
  });
});

describe("an onboarding answer", () => {
  it("reads a skipped answer left out as null", () => {
    expect(onboardingAnswerInputSchema.parse({ question: "targetDate" })).toStrictEqual({
      question: "targetDate",
      targetDate: null,
    });

    expect(onboardingAnswerInputSchema.parse({ question: "role" })).toStrictEqual({
      question: "role",
      role: null,
    });

    expect(onboardingAnswerInputSchema.parse({ question: "level" })).toStrictEqual({
      level: null,
      question: "level",
    });
  });
});
