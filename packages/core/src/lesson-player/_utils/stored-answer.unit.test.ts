import { describe, expect, it } from "vitest";
import { type PlayableActivityStep, type PlayableLanguageStep } from "../playable-lesson";
import { toStoredAnswer } from "./stored-answer";

function matchStep(): PlayableLanguageStep {
  return {
    exercise: {
      content: { pairs: [{ left: "чај", right: "чај" }] },
      fillBlankOptions: [],
      id: "step",
      kind: "matchColumns",
      matchColumnsRightItems: ["tea", "чај"],
      position: 0,
      readingPromptWords: [],
      sentence: null,
      sentenceWordOptions: [],
      translationOptions: [],
      vocabularyOptions: [],
      word: null,
      wordBankOptions: [],
    },
    id: "step",
    kind: "matchColumns",
    position: 0,
    skillId: null,
    wordHints: null,
  } as unknown as PlayableLanguageStep;
}

describe(toStoredAnswer, () => {
  it("reads a Latin reader's matched pair back as the stored tiles", () => {
    const answer = toStoredAnswer({
      answer: { kind: "matchColumns", mistakes: 0, userPairs: [{ left: "čaj", right: "čaj" }] },
      language: "sr",
      step: matchStep(),
    });

    expect(answer).toStrictEqual({
      kind: "matchColumns",
      mistakes: 0,
      userPairs: [{ left: "чај", right: "чај" }],
    });
  });

  it("leaves a language read one way, and text no tile holds, as sent", () => {
    const sent = {
      kind: "matchColumns" as const,
      mistakes: 0,
      userPairs: [{ left: "čaj", right: "tea" }],
    };

    expect(toStoredAnswer({ answer: sent, language: "ru", step: matchStep() })).toBe(sent);

    expect(toStoredAnswer({ answer: sent, language: "sr", step: matchStep() })).toStrictEqual({
      ...sent,
      userPairs: [{ left: "чај", right: "tea" }],
    });
  });

  it("reads a Latin reader's pattern table ending back as the stored one", () => {
    const step = {
      content: {
        fields: {
          choices: ["ам", "аш", "а"],
          rows: [{ answer: "ам", blank: "игр", label: "ја", model: "читам" }],
        },
        template: "patternTable",
      },
      id: "table",
      kind: "activity",
      position: 0,
    } as unknown as PlayableActivityStep;

    const answer = toStoredAnswer({
      answer: { answer: { kind: "assignment", pairs: { "0": "am" } }, kind: "activity" },
      language: "sr",
      step,
    });

    expect(answer).toStrictEqual({
      answer: { kind: "assignment", pairs: { "0": "ам" } },
      kind: "activity",
    });
  });

  it("keeps a gloss that reads like a tile from standing in for it", () => {
    const step = {
      content: {
        fields: {
          choices: ["а", "о"],
          modelMeaning: "a",
          rows: [
            { answer: "а", blank: "жен", label: "она", model: "мама" },
            { answer: "о", blank: "сел", label: "оно", model: "село" },
          ],
        },
        template: "patternTable",
      },
      id: "table",
      kind: "activity",
      position: 0,
    } as unknown as PlayableActivityStep;

    const answer = toStoredAnswer({
      answer: { answer: { kind: "assignment", pairs: { "0": "a", "1": "o" } }, kind: "activity" },
      language: "sr",
      step,
    });

    expect(answer).toStrictEqual({
      answer: { kind: "assignment", pairs: { "0": "а", "1": "о" } },
      kind: "activity",
    });
  });
});
