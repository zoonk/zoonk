import { describe, expect, it } from "vitest";
import { writeFractions } from "./written-fractions";

describe(writeFractions, () => {
  it.each([
    ["Pinte um quarto da pizza.", "Pinte 1/4 da pizza."],
    ["Dois terços de 12 são 8", "2/3 de 12 são 8"],
    ["um inteiro e três décimos", "um inteiro e 3/10"],
    ["Dois e um quarto", "Dois e 1/4"],
    ["Qual é maior, um quarto ou um terço?", "Qual é maior, 1/4 ou 1/3?"],
    ["Some um quarto e 1/2", "Some 1/4 e 1/2"],
    ["Um quarto mede 3 m por 4 m. Qual é a área?", "Um quarto mede 3 m por 4 m. Qual é a área?"],
    ["Uma sala e um quarto têm 20 m²", "Uma sala e um quarto têm 20 m²"],
    // The second question's choices start on a line of their own.
    ["Conte um\nquarto", "Conte um\nquarto"],
    ["O quarto aluno e o segundo quarto", "O quarto aluno e o segundo quarto"],
    ["algum quarto", "algum quarto"],
  ])("writes %j as %j", (words, written) => {
    expect(writeFractions(words)).toBe(written);
  });
});
