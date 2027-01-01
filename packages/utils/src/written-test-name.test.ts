import { describe, expect, it } from "vitest";
import { isWrittenTestName } from "./written-test-name";

describe(isWrittenTestName, () => {
  it.each([
    "Prova discursiva",
    "Prova Discursiva (P3)",
    "Prova discursiva (Redação)",
    "Questões discursivas",
    "Redação",
    "Redação e Discursiva",
    " Peça técnica ",
    "Essay",
  ])("knows %s as a test answered in writing", (name) => {
    expect(isWrittenTestName(name)).toBe(true);
  });

  it.each([
    "Redação Oficial",
    "Língua Portuguesa e Redação Oficial",
    "Registro e Redação",
    "Noções de Redação",
    "Direito Penal",
  ])("keeps %s a subject to study", (name) => {
    expect(isWrittenTestName(name)).toBe(false);
  });
});
