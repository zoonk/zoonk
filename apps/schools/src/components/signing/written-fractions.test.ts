import { describe, expect, it } from "vitest";
import { writeFractions } from "./written-fractions";

describe(writeFractions, () => {
  it.each([
    ["Pinte um quarto da pizza.", "Pinte 1/4 da pizza."],
    ["Dois terços de 12 são 8", "2/3 de 12 são 8"],
    ["um inteiro e três décimos", "um inteiro e 3/10"],
    // The second question's choices start on a line of their own.
    ["Conte um\nquarto", "Conte um\nquarto"],
    ["O quarto aluno e o segundo quarto", "O quarto aluno e o segundo quarto"],
    ["algum quarto", "algum quarto"],
  ])("writes %j as %j", (words, written) => {
    expect(writeFractions(words)).toBe(written);
  });
});
