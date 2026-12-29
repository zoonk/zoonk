import { describe, expect, it } from "vitest";
import {
  languageConversation,
  languageLessonDraft,
  sameLanguageLessonDraft,
} from "../_test-utils/language-lesson-draft";
import { buildLanguageLessonSteps } from "./language-lesson-steps";

const WORD_IDS = ["word-rent", "word-deposit", "word-utilities"];
const SENTENCE_IDS = ["sentence-rent", "sentence-deposit", "sentence-utilities"];

function build(content = languageLessonDraft(), learnerLanguage = "pt") {
  return buildLanguageLessonSteps({
    content,
    place: { learnerLanguage, level: "B1", targetLanguage: "en" },
    sentenceIds: [...SENTENCE_IDS, "sentence-reply"],
    wordIds: WORD_IDS,
  });
}

describe(buildLanguageLessonSteps, () => {
  it("points word and sentence screens at their shared rows", () => {
    const steps = build();

    expect(
      steps.filter((step) => step.kind === "vocabulary").map((step) => step.wordId),
    ).toStrictEqual(WORD_IDS);

    expect(
      steps.filter((step) => step.sentenceId).map((step) => [step.kind, step.sentenceId]),
    ).toStrictEqual([
      ["reading", "sentence-rent"],
      ["listening", "sentence-deposit"],
      ["reading", "sentence-utilities"],
      ["spokenAnswer", "sentence-deposit"],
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
      "listening",
      "vocabulary",
      "vocabulary",
      "listening",
      "explanation",
      "fillBlank",
      "listening",
      "spokenAnswer",
      "typedAnswer",
      "spokenAnswer",
    ]);

    expect(steps.findLast((step) => step.kind === "spokenAnswer")?.content).toStrictEqual({
      inView: false,
      language: "en",
      prompt: "Read the fact about plants aloud.",
      targetText: "Plants need water to grow",
    });

    expect(steps.find((step) => step.kind === "explanation")?.content).toStrictEqual({
      text: [
        "1. After a plural subject like `plants`, the verb has no -s. `Plants need water`",
        "2. In a question, the verb has no -s either. ✗ `Do plants needs light?` ✓ `Do plants need light?`",
      ].join("\n"),
      tip: {
        language: "en",
        steps: [
          {
            parts: [{ text: "Plants " }, { mark: true, text: "need" }, { text: " water" }],
            text: "After a plural subject like `plants`, the verb has no -s.",
          },
          {
            mistake: "Do plants needs light?",
            parts: [{ text: "Do plants " }, { mark: true, text: "need" }, { text: " light?" }],
            text: "In a question, the verb has no -s either.",
          },
        ],
      },
      title: "Verbs after plural subjects",
    });
  });

  it("carries a chat's earlier turns into the next reply, on the rows of the lines it sends", () => {
    const steps = build(languageLessonDraft({ conversation: languageConversation() }));

    expect(steps.filter((step) => step.kind === "reply")).toMatchObject([
      { sentenceId: "sentence-rent" },
      {
        content: {
          thread: [
            { speaker: "them" },
            { speaker: "you", text: "How much is the rent?" },
            { speaker: "them" },
          ],
        },
        sentenceId: "sentence-reply",
      },
    ]);
  });

  it("does not ask the learner to send a fixed placeholder as their own name", () => {
    const conversation = languageConversation();
    conversation.turns[1]!.reply.sentence = "My name is [name].";

    expect(build(languageLessonDraft({ conversation })).some((step) => step.kind === "reply")).toBe(
      false,
    );
  });
});
