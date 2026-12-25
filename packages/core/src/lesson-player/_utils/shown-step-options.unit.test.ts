import {
  activityContentFixtures,
  writtenPracticeFixtures,
} from "@zoonk/testing/fixtures/activity-contents";
import { assert, describe, expect, it } from "vitest";
import {
  type ActivityStepContent,
  activityContentSchema,
} from "../../library/activities/activity-templates";
import { validateWrittenActivity } from "../../library/activities/validate-activity";
import { gradeStepAnswer } from "../grade-step-answer";
import { type PlayableActivityStep, type PlayableLanguageStep } from "../playable-lesson";
import { showStepOptions } from "./shown-step-options";

const lesson = { language: "pt", targetLanguage: "en" };
const SENTENCE = ["I", "like", "green", "apples"];
const BANK = ["apples", "green", "I", "like", "red", "you"];

function tile(word: string) {
  return { audioUrl: null, romanization: null, translation: null, word };
}

const reading: PlayableLanguageStep = {
  exercise: {
    content: {},
    fillBlankOptions: [],
    id: "0199a0b1-0000-7000-8000-0000000000aa",
    kind: "reading",
    matchColumnsRightItems: [],
    position: 0,
    readingPromptWords: [],
    sentence: null,
    sentenceWordOptions: SENTENCE.map((word) => tile(word)),
    translationOptions: [],
    vocabularyOptions: [],
    word: null,
    wordBankOptions: BANK.map((word) => tile(word)),
  },
  id: "0199a0b1-0000-7000-8000-0000000000aa",
  kind: "reading",
  position: 0,
  skillId: null,
  wordHints: null,
};

function words(step: ReturnType<typeof showStepOptions>, list: "sentence" | "bank") {
  if (!("exercise" in step)) {
    throw new Error("Expected a language step");
  }

  const tiles =
    list === "sentence" ? step.exercise.sentenceWordOptions : step.exercise.wordBankOptions;

  return tiles.map((option) => option.word);
}

function activityStep(content: ActivityStepContent): PlayableActivityStep {
  return {
    citation: null,
    content,
    id: "sort",
    image: null,
    imagePending: false,
    kind: "activity",
    marks: null,
    minTolerance: null,
    offersSolution: false,
    position: 0,
    roundedAnswer: null,
    skillId: null,
  };
}

describe(showStepOptions, () => {
  it("writes out what a case is judged by, for the apps installed before cases drew it", () => {
    const practice = validateWrittenActivity(writtenPracticeFixtures.luggage);
    assert(practice.ok);
    const step = activityStep(practice.content);
    const shown = showStepOptions({ lesson, seed: "one", step });
    assert(shown.kind === "activity" && shown.content.template === "categorize");

    expect(shown.content.fields.items[0]?.text).toMatch(/^Caio levou botas.*12.kg.*10.kg$/su);
  });

  it("opens without a matching row, keeps repeated cards and resumes in the same order", () => {
    for (const rights of [
      ["a", "b"],
      ["a", "b", "c"],
      ["a", "a", "b", "c"],
      ["a", "b", "c", "d", "e"],
    ]) {
      const pairs = rights.map((right, i) => ({ left: String(i), right }));

      const step: PlayableLanguageStep = {
        ...reading,
        exercise: {
          ...reading.exercise,
          content: { pairs },
          kind: "matchColumns",
          matchColumnsRightItems: rights.toReversed(),
        },
        kind: "matchColumns",
      };

      for (const seed of ["first", "second", "third", "fourth"]) {
        const shown = showStepOptions({ lesson, seed, step });

        if (shown.kind !== "matchColumns") {
          throw new Error("Expected a matching step");
        }

        const column = shown.exercise.matchColumnsRightItems;

        expect(column.toSorted()).toStrictEqual(rights);
        expect(column.some((right, index) => right === rights[index])).toBe(false);
        expect(showStepOptions({ lesson, seed, step })).toStrictEqual(shown);
      }
    }
  });

  it("keeps a reading's sentence in its order, since apps check the arranged answer against it", () => {
    const shown = showStepOptions({ lesson, seed: "sitting", step: reading });

    expect(words(shown, "sentence")).toStrictEqual(SENTENCE);
    expect(words(shown, "bank")).not.toStrictEqual(BANK);
    expect(words(shown, "bank").toSorted()).toStrictEqual(BANK.toSorted());
  });

  it("never shows a short sentence's words in their own order", () => {
    const greeting: PlayableLanguageStep = {
      ...reading,
      exercise: {
        ...reading.exercise,
        sentence: {
          audioUrl: null,
          distractors: [],
          explanation: null,
          id: "sentence",
          ordersPending: false,
          otherSentenceOrders: [],
          otherTranslationOrders: [],
          readsItself: false,
          romanization: null,
          sentence: "田中さん、おはようございます",
          translation: "Good morning, Mr. Tanaka",
          translationDistractors: [],
        },
        wordBankOptions: ["田中さん、", "おはようございます", "こんばんは"].map((word) =>
          tile(word),
        ),
      },
    };

    const answers = Array.from({ length: 40 }, (_, index) =>
      words(showStepOptions({ lesson, seed: `sitting-${index}`, step: greeting }), "bank").filter(
        (word) => word !== "こんばんは",
      ),
    );

    expect(answers.every((answer) => answer.join(" ") === "おはようございます 田中さん、")).toBe(
      true,
    );
  });

  it("withholds sort keys and reasons until the placement has been checked", () => {
    const content = activityContentSchema.parse(activityContentFixtures.categorize);

    if (content.template !== "categorize") {
      throw new Error("Expected a sort");
    }

    const step = activityStep(content);

    const shown = showStepOptions({ lesson, seed: "sitting", step });
    const { items, groups } = content.fields;

    expect(shown).toMatchObject({
      content: {
        check: { explanation: " " },
        fields: {
          groups: groups.map(({ label }) => ({ label, rule: " " })),
          items: items.map(({ text }) => ({ groupId: " ", text, why: " " })),
        },
      },
    });

    const pairs = Object.fromEntries(items.map((item) => [item.id, item.groupId]));

    expect(
      gradeStepAnswer({
        answer: { answer: { kind: "assignment", pairs }, kind: "activity" },
        language: "en",
        step,
      }),
    ).toMatchObject({
      expected: {
        answer: { pairs },
        reasons: Object.fromEntries(items.map((item) => [item.id, item.why])),
      },
      isCorrect: true,
    });
  });
});
