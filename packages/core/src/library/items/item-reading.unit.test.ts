import { describe, expect, it } from "vitest";
import { findReadingTells, isLightQuestion } from "./item-reading";

const options = [
  { isCorrect: true, text: "The pack of 6" },
  { isCorrect: false, text: "The pack of 12" },
  { isCorrect: false, text: "Both cost the same" },
];

function message(place: string, vehicle: string): string {
  return `Someone has fallen at ${place} and cannot get up. Please send ${vehicle} right now.`;
}

describe(isLightQuestion, () => {
  it("accepts a question read at a glance and sets aside a long case or sentence-length options", () => {
    expect(
      isLightQuestion({ context: "A shop sells packs.", options, question: "Which is cheaper?" }),
    ).toBe(true);

    expect(
      isLightQuestion({ context: null, statement: "Water boils at 100 °C at sea level." }),
    ).toBe(true);

    expect(
      isLightQuestion({ context: "A".repeat(320), options, question: "Which is cheaper?" }),
    ).toBe(false);

    expect(
      isLightQuestion({
        options: [
          ...options,
          { text: "I ordered a blue sweater but got a black one, can I swap it for the blue one?" },
        ],
        question: "What do you write?",
      }),
    ).toBe(false);

    expect(
      isLightQuestion({
        options: Array.from({ length: 5 }, () => ({ text: "B".repeat(60) })),
        question: "C".repeat(250),
      }),
    ).toBe(false);

    expect(isLightQuestion(null)).toBe(false);
  });
});

describe(findReadingTells, () => {
  it("finds nothing in a short question with options of one kind", () => {
    expect(
      findReadingTells({
        content: { options, question: "Which is cheaper per can?" },
        forLearning: true,
      }),
    ).toStrictEqual([]);
  });

  it("flags a right option that is the only long one", () => {
    expect(
      findReadingTells({
        content: {
          options: [
            { isCorrect: false, text: "Stretch it to 50 feet" },
            { isCorrect: true, text: "Slide it somewhere else without turning it" },
            { isCorrect: false, text: "Turn it to point north" },
          ],
          question: "Which change keeps it the same vector?",
        },
        forLearning: false,
      }),
    ).toStrictEqual(["The right option is the only long one."]);
  });

  it("leaves an exam's fixed answer list alone", () => {
    expect(
      findReadingTells({
        content: {
          fixedOrder: true,
          options: [
            { isCorrect: false, text: "Quantity A is greater" },
            { isCorrect: false, text: "Quantity B is greater" },
            { isCorrect: false, text: "The two quantities are equal" },
            {
              isCorrect: true,
              text: "The relationship cannot be determined from the information given",
            },
          ],
          question: "Compare the quantities.",
        },
        forLearning: false,
      }),
    ).toStrictEqual([]);
  });

  it("flags options that copy one long message with a detail changed, only in practice", () => {
    const content = {
      options: [
        { isCorrect: true, text: message("Main Street 8", "an ambulance") },
        { isCorrect: false, text: message("Main Street 8", "a fire truck") },
        { isCorrect: false, text: message("Main Street 18", "an ambulance") },
        { isCorrect: false, text: message("Main Street 8", "a police car") },
      ],
      question: "What do you say on the phone?",
    };

    expect(findReadingTells({ content, forLearning: true })).toStrictEqual([
      "It takes more than a glance to read.",
      "The options repeat one long sentence with a detail changed.",
    ]);

    expect(findReadingTells({ content, forLearning: false })).toStrictEqual([]);
  });
});
