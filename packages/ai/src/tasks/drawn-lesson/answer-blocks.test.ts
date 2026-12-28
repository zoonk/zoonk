import { describe, expect, it } from "vitest";
import { changeWords } from "./answer-blocks";

describe(changeWords, () => {
  it("puts back a field the answer lacked, and nothing outside the lesson", () => {
    const lesson = { cases: [{ text: "Water boils." }] };

    expect(
      changeWords(lesson, [
        { path: "question", value: { ask: "Does it?" } },
        { path: "cases[0].after", value: "It's steam." },
        { path: "cases[3].text", value: "Nowhere." },
        { path: "__proto__.polluted", value: true },
      ]),
    ).toStrictEqual({
      cases: [{ after: "It's steam.", text: "Water boils." }],
      question: { ask: "Does it?" },
    });

    expect({}).not.toHaveProperty("polluted");
  });
});
