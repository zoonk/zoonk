import { describe, expect, it } from "vitest";
import { parseStepContent } from "../../steps/contract/step-contract";
import {
  languageDialogue,
  languageLessonDraft,
  languagePatternTable,
  sameLanguageLessonDraft,
} from "../_test-utils/language-lesson-draft";
import { buildLanguageLessonSteps } from "./language-lesson-steps";

const WORD_IDS = ["word-rent", "word-deposit", "word-utilities"];
const SENTENCE_IDS = ["sentence-rent", "sentence-deposit", "sentence-utilities"];

function build(content = languageLessonDraft(), learnerLanguage = "pt") {
  return buildLanguageLessonSteps({
    content,
    learnerLanguage,
    sentenceIds: SENTENCE_IDS,
    targetLanguage: "en",
    wordIds: WORD_IDS,
  });
}

describe(buildLanguageLessonSteps, () => {
  it("stores every screen in the step contract", () => {
    for (const step of build()) {
      expect(() => parseStepContent(step.kind, step.content)).not.toThrow();
    }
  });

  it("points word and sentence screens at their shared rows", () => {
    const steps = build();

    expect(
      steps.filter((step) => step.kind === "vocabulary").map((step) => step.wordId),
    ).toStrictEqual(WORD_IDS);

    expect(
      steps.filter((step) => step.kind === "translation").map((step) => step.wordId),
    ).toStrictEqual(["word-deposit", "word-utilities", "word-rent"]);

    expect(
      steps.filter((step) => step.sentenceId).map((step) => [step.kind, step.sentenceId]),
    ).toStrictEqual([
      ["reading", "sentence-rent"],
      ["reading", "sentence-deposit"],
      ["listening", "sentence-utilities"],
      ["spokenAnswer", "sentence-rent"],
      ["spokenAnswer", "sentence-utilities"],
    ]);
  });

  it("never asks the learner to say a lone word, even one the writer gave a speaking prompt", () => {
    const draft = languageLessonDraft();

    const steps = build({
      ...draft,
      sentences: draft.sentences.map((sentence) => ({ ...sentence, sentence: "Rent!" })),
    });

    expect(steps.filter((step) => step.kind === "spokenAnswer")).toStrictEqual([]);
  });

  it("in the learner's own language, hears and builds every sentence instead of translating it", () => {
    const steps = build(sameLanguageLessonDraft(), "en");

    expect(steps.map((step) => step.kind)).toStrictEqual([
      "vocabulary",
      "vocabulary",
      "vocabulary",
      "translation",
      "translation",
      "translation",
      "explanation",
      "fillBlank",
      "listening",
      "listening",
      "listening",
      "spokenAnswer",
      "typedAnswer",
      "summary",
    ]);

    expect(steps.find((step) => step.kind === "spokenAnswer")?.content).toStrictEqual({
      language: "en",
      prompt: "Read the fact about plants aloud.",
      targetText: "Plants need water to grow",
    });

    expect(steps.find((step) => step.kind === "explanation")?.content).toStrictEqual({
      text: "After a plural subject like `plants`, the verb has no -s.\n\n- `Plants need water`\n- `Do plants need light?`",
      title: "Verbs after plural subjects",
    });
  });

  it("shows the pattern table after the tip and the dialogue before the learner speaks", () => {
    const steps = build(
      languageLessonDraft({ dialogue: languageDialogue(), patternTable: languagePatternTable() }),
    );

    expect(steps.map((step) => step.kind)).toStrictEqual([
      "vocabulary",
      "vocabulary",
      "vocabulary",
      "translation",
      "translation",
      "translation",
      "explanation",
      "activity",
      "fillBlank",
      "reading",
      "reading",
      "listening",
      "activity",
      "spokenAnswer",
      "spokenAnswer",
      "typedAnswer",
      "summary",
    ]);

    expect(
      steps.filter((step) => step.kind === "activity").map((step) => step.content),
    ).toMatchObject([
      { check: { kind: "interaction" }, template: "patternTable" },
      {
        check: { kind: "interaction" },
        fields: {
          language: "en",
          replies: [{ id: "reply-1" }, { id: "reply-2" }, { id: "reply-3" }],
        },
        template: "dialogueSimulator",
      },
    ]);
  });

  it("leaves out a dialogue whose replies don't have exactly one best", () => {
    const dialogue = languageDialogue();

    const steps = build(
      languageLessonDraft({
        dialogue: {
          ...dialogue,
          replies: dialogue.replies.map((reply) => ({ ...reply, isBest: true })),
        },
      }),
    );

    expect(steps.some((step) => step.kind === "activity")).toBe(false);
  });
});
