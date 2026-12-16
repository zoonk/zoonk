import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { type PlayableLanguageStep } from "../../lesson-player/playable-lesson";
import {
  type TaughtStep,
  pickLanguageQuestions,
  writeLanguageQuestions,
} from "./language-questions";

type Exercise = PlayableLanguageStep["exercise"];

function taughtStep({
  missed = false,
  ...exercise
}: Partial<Exercise> & Pick<Exercise, "kind"> & { missed?: boolean }): TaughtStep {
  const id = randomUUID();

  const step: PlayableLanguageStep = {
    exercise: {
      content: {},
      fillBlankOptions: [],
      id,
      matchColumnsRightItems: [],
      position: 0,
      readingPromptWords: [],
      sentence: null,
      sentenceWordOptions: [],
      translationOptions: [],
      vocabularyOptions: [],
      word: null,
      wordBankOptions: [],
      ...exercise,
    },
    id,
    kind: exercise.kind,
    position: 0,
    skillId: null,
    wordHints: null,
  };

  return { language: "en", lessonId: "lesson", missed, shown: step, skillId: randomUUID(), step };
}

function sentenceStep(
  [sentence, translation]: readonly [string, string],
  { kind = "listening", missed = false }: { kind?: "listening" | "reading"; missed?: boolean } = {},
) {
  return taughtStep({
    kind,
    missed,
    sentence: {
      audioUrl: null,
      distractors: [],
      explanation: null,
      id: randomUUID(),
      ordersPending: false,
      otherSentenceOrders: [],
      otherTranslationOrders: [],
      readsItself: sentence === translation,
      romanization: null,
      sentence,
      translation,
      translationDistractors: [],
    },
  });
}

function askWater(readings: readonly (string | null)[]) {
  const [asked] = writeLanguageQuestions([
    taughtStep({
      kind: "translation",
      translationOptions: ["水", "茶"].map((word, index) => ({
        audioUrl: null,
        id: `word-${index}`,
        romanization: readings[index] ?? null,
        word,
      })),
      word: {
        audioUrl: null,
        distractors: ["茶"],
        id: "word-0",
        pronunciation: null,
        romanization: null,
        translation: "water",
        word: "水",
      },
    }),
  ]);

  return asked?.question.options.map((option) => option.text);
}

describe(writeLanguageQuestions, () => {
  it("never offers a second right sentence, and puts the likeliest mix-ups beside the right one", () => {
    const [question] = writeLanguageQuestions([
      sentenceStep(["¿Dónde está el baño?", "Where is the bathroom?"]),
      sentenceStep(["¿Dónde queda el baño?", "Where is the bathroom?"]),
      sentenceStep(["Me llamo Ana", "My name is Ana"]),
      sentenceStep(["Quiero un café", "I want a coffee"]),
      sentenceStep(["¿Dónde está el banco?", "Where is the bank?"]),
      sentenceStep(["El baño es grande", "The bathroom is big"]),
    ]);

    expect(question?.question.options).toStrictEqual([
      { isCorrect: true, text: "Where is the bathroom?" },
      { isCorrect: false, text: "Where is the bank?" },
      { isCorrect: false, text: "The bathroom is big" },
      { isCorrect: false, text: "My name is Ana" },
    ]);
  });

  it("shows readings only when every option has one, so a reading never marks the answer", () => {
    expect(askWater(["mizu", "ocha"])).toStrictEqual(["水 (mizu)", "茶 (ocha)"]);
    expect(askWater(["mizu", null])).toStrictEqual(["水", "茶"]);
  });

  it("asks each letter of an alphabet lesson with one right sound", () => {
    const questions = writeLanguageQuestions([
      taughtStep({
        content: {
          pairs: [
            { left: "б", right: "b" },
            { left: "в", right: "v" },
            { left: "г", right: "g" },
          ],
        },
        kind: "matchColumns",
      }),
    ]);

    expect(questions.map(({ question }) => question.question)).toStrictEqual(["б", "в", "г"]);

    for (const { question } of questions) {
      expect(question.options.filter((option) => option.isCorrect)).toHaveLength(1);
      expect(new Set(question.options.map((option) => option.text)).size).toBe(3);
    }
  });
});

describe(pickLanguageQuestions, () => {
  it("asks what the learner missed first, and nothing twice", () => {
    const questions = writeLanguageQuestions([
      sentenceStep(["Uno", "One"]),
      sentenceStep(["Dos", "Two"]),
      sentenceStep(["Tres", "Three"], { missed: true }),
      sentenceStep(["Uno", "One"]),
    ]);

    expect(
      pickLanguageQuestions({ count: 6, questions }).map(({ question }) => question.question),
    ).toStrictEqual(["Tres", "Uno", "Dos"]);
  });
});
