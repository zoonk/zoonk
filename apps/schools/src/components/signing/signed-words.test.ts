import { describe, expect, it } from "vitest";
import { readQuestionWords, writeFormula } from "./signed-words";

describe(writeFormula, () => {
  /** The translator signs "um quarto" as a bedroom, and "1/4" as a fraction. */
  it.each([
    [String.raw`\frac{1}{4}`, "1/4"],
    [String.raw`3 \times 4 = 12`, "3 x 4 = 12"],
    [String.raw`25\%`, "25%"],
    [String.raw`12 \div 3`, "12 ÷ 3"],
    [String.raw`5\,\text{cm}`, "5 cm"],
  ])("writes %s as %s", (latex, written) => {
    expect(writeFormula(latex)).toBe(written);
  });
});

describe(readQuestionWords, () => {
  it("says the question and its choices, one to a line", () => {
    const words = readQuestionWords({
      context: null,
      options: [String.raw`$\frac{1}{4}$`, "**Metade**"],
      question: "Qual é a maior?",
    });

    expect(words).toBe("Qual é a maior?\n1/4\nMetade");
  });
});
