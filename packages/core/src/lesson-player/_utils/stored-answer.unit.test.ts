import { segmentWords } from "@zoonk/utils/string";
import { describe, expect, it } from "vitest";
import { inReaderScript } from "../../language/reading-script/_utils/in-reader-script";
import { parseStepContent } from "../../library/steps/contract/step-contract";
import { type SerializedStep } from "../../player/contracts/prepare-lesson-data";
import { type LessonStepAnswer } from "../contract";
import { gradeStepAnswer } from "../grade-step-answer";
import {
  type PlayableActivityStep,
  type PlayableLanguageStep,
  type PlayableLibraryStep,
} from "../playable-lesson";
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

const LINE = {
  audioUrl: null,
  distractors: [],
  explanation: null,
  id: "line",
  ordersPending: false,
  otherSentenceOrders: [["хвала"]],
  otherTranslationOrders: [],
  readsItself: false,
  romanization: null,
  sentence: "Хвала вам",
  translation: "Thank you",
  translationDistractors: [],
};

function exerciseStep(exercise: Partial<SerializedStep> & Pick<SerializedStep, "kind">) {
  const base = matchStep();

  return {
    ...base,
    exercise: { ...base.exercise, content: {}, sentence: LINE, ...exercise },
    kind: exercise.kind,
  } as PlayableLanguageStep;
}

function sayStep(): PlayableLibraryStep {
  return {
    content: { language: "sr", prompt: "Thank you", targetText: "Хвала вам" },
    fromMemory: { tiles: [] },
    id: "step",
    kind: "spokenAnswer",
    listening: exerciseStep({ kind: "listening" }).exercise,
    position: 0,
    skillId: null,
  } as unknown as PlayableLibraryStep;
}

type Served = SerializedStep;

const linesOf = (served: Served) => segmentWords(served.sentence?.sentence ?? "");

const otherLineOf = (served: Served) => served.sentence?.otherSentenceOrders[0] ?? [];

/**
 * Each kind of answer code grades, given right from the screen as a Latin reader is served it: the
 * screens it answers, and how. A new kind of answer has no entry, so it doesn't compile until it
 * says what a right one is. Null for one that sends an id, a number or the learner's own text.
 */
const RIGHT_ANSWERS: Record<
  LessonStepAnswer["kind"],
  { answers: (served: Served) => LessonStepAnswer[]; steps: () => PlayableLibraryStep[] } | null
> = {
  activity: null,
  check: null,
  fillBlank: {
    answers: (served) => [
      { kind: "fillBlank", userAnswers: parseStepContent("fillBlank", served.content).answers },
    ],
    steps: () => [
      exerciseStep({
        content: {
          answers: ["вам"],
          distractors: [],
          feedback: "",
          template: "Хвала [BLANK]",
        } as unknown as SerializedStep["content"],
        kind: "fillBlank",
      }),
    ],
  },
  listening: {
    answers: () => [{ arrangedWords: ["Thank", "you"], kind: "listening" }],
    steps: () => [exerciseStep({ kind: "listening" }), sayStep()],
  },
  matchColumns: {
    answers: (served) => [
      {
        kind: "matchColumns",
        mistakes: 0,
        userPairs: parseStepContent("matchColumns", served.content).pairs,
      },
    ],
    steps: () => [matchStep()],
  },
  multipleChoice: null,
  reading: {
    answers: (served) => [
      { arrangedWords: linesOf(served), kind: "reading" },
      { arrangedWords: otherLineOf(served), kind: "reading" },
    ],
    steps: () => [exerciseStep({ kind: "reading" }), sayStep()],
  },
  reply: {
    answers: (served) => [{ arrangedWords: linesOf(served), kind: "reply" }],
    steps: () => [exerciseStep({ kind: "reply" })],
  },
  said: null,
  spokenAnswer: null,
  translation: null,
  typedAnswer: null,
};

describe(toStoredAnswer, () => {
  it.each(Object.entries(RIGHT_ANSWERS))(
    "keeps a Latin reader's right answer right, whichever screen it answers: %s",
    (_, kind) => {
      for (const step of kind?.steps() ?? []) {
        const shown = inReaderScript(step, { language: "sr", script: "Latn" });
        const served = shown.kind === "spokenAnswer" ? shown.listening : null;
        const exercise = "exercise" in shown ? shown.exercise : served;

        for (const answer of exercise ? (kind?.answers(exercise) ?? []) : []) {
          expect(JSON.stringify(answer)).not.toMatch(/\p{Script=Cyrillic}/u);

          const graded = gradeStepAnswer({
            answer: toStoredAnswer({ answer, language: "sr", step }),
            language: "en",
            step,
          });

          expect(graded).toMatchObject({ isCorrect: true });
        }
      }
    },
  );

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
