import { describe, expect, it } from "vitest";
import { screenContentProblem } from "./screen-content";

const blank = {
  answers: ["је"],
  distractors: ["су", "си"],
  feedback: "Use је with one thing.",
  template: "Колико [BLANK] кирија?",
};

const patternTable = {
  check: { explanation: "Играти иде као читати.", kind: "interaction" },
  fields: {
    choices: ["ам", "аш", "а"],
    modelMeaning: "to read",
    modelWord: "читати",
    newMeaning: "to play",
    newWord: "играти",
    rows: [
      { answer: "играм", blank: true, label: "ја", labelMeaning: "I", model: "читам" },
      { answer: "играш", blank: false, label: "ти", labelMeaning: "you", model: "читаш" },
    ],
  },
  prompt: "Use the pattern of читати to finish играти.",
  template: "patternTable",
};

describe("a language lesson screen's script and romanization", () => {
  it("accepts a Serbian pattern table written in Cyrillic and refuses one in Latin", () => {
    expect(
      screenContentProblem({ content: patternTable, kind: "activity", language: "sr", tables: [] }),
    ).toBeNull();

    expect(
      screenContentProblem({
        content: {
          ...patternTable,
          fields: { ...patternTable.fields, modelWord: "čitati", newWord: "igrati" },
        },
        kind: "activity",
        language: "sr",
        tables: [],
      }),
    ).toContain('"čitati"');
  });

  it("accepts a Serbian blank written in Cyrillic", () => {
    expect(
      screenContentProblem({ content: blank, kind: "fillBlank", language: "sr", tables: [] }),
    ).toBeNull();
  });

  it("refuses a Serbian blank with a choice in Latin letters", () => {
    expect(
      screenContentProblem({
        content: { ...blank, distractors: ["su", "си"] },
        kind: "fillBlank",
        language: "sr",
        tables: [],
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
      screenContentProblem({ content: spoken, kind: "spokenAnswer", language: "sr", tables: [] }),
    ).toContain('"Koliko je kirija?"');

    expect(
      screenContentProblem({
        content: { ...spoken, romanization: "Koliko je kirija?" },
        kind: "spokenAnswer",
        language: "sr",
        tables: [],
      }),
    ).toBeNull();
  });

  it("checks no script for a lesson in a language written in one", () => {
    expect(
      screenContentProblem({
        content: { ...blank, distractors: ["su", "си"] },
        kind: "fillBlank",
        language: "ru",
        tables: [],
      }),
    ).toBeNull();
  });
});
