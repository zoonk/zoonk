import { describe, expect, it } from "vitest";
import { screenContentProblem } from "./screen-content";

const blank = {
  answers: ["је"],
  distractors: ["су", "си"],
  feedback: "Use је with one thing.",
  template: "Колико [BLANK] кирија?",
};

describe(screenContentProblem, () => {
  it("accepts a Serbian blank written in Cyrillic", () => {
    expect(screenContentProblem({ content: blank, kind: "fillBlank", language: "sr" })).toBeNull();
  });

  it("refuses a Serbian blank with a choice in Latin letters", () => {
    expect(
      screenContentProblem({
        content: { ...blank, distractors: ["su", "си"] },
        kind: "fillBlank",
        language: "sr",
      }),
    ).toContain('"su"');
  });

  it("refuses a Serbian romanization other than the text converted", () => {
    const spoken = {
      language: "sr",
      prompt: "Ask about the rent",
      romanization: "Kolko je kirija?",
      targetText: "Колико је кирија?",
    };

    expect(
      screenContentProblem({ content: spoken, kind: "spokenAnswer", language: "sr" }),
    ).toContain('"Koliko je kirija?"');

    expect(
      screenContentProblem({
        content: { ...spoken, romanization: "Koliko je kirija?" },
        kind: "spokenAnswer",
        language: "sr",
      }),
    ).toBeNull();
  });

  it("checks no script for a lesson in a language written in one", () => {
    expect(
      screenContentProblem({
        content: { ...blank, distractors: ["su", "си"] },
        kind: "fillBlank",
        language: "ru",
      }),
    ).toBeNull();
  });
});
