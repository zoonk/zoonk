import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { type StepKind } from "@zoonk/db";
import { isSameLanguage } from "@zoonk/utils/languages";
import { safeParseStepContent } from "../../steps/contract/step-contract";
import { isSentenceToSay } from "../spoken-answer-match";
import { grammarTipText, isSameText, toStoredGrammarTip } from "./grammar-tip";
import { buildLanguageActivities } from "./language-lesson-activities";

export type LanguageStepToSave = {
  kind: StepKind;
  content: object;
  wordId: string | null;
  sentenceId: string | null;
};

type LanguageLessonStepsInput = {
  content: LanguageLessonContent;
  learnerLanguage: string;
  sentenceIds: readonly string[];
  targetLanguage: string;
  wordIds: readonly string[];
};

/** Saying a sentence out loud is the most tiring screen, so a lesson asks for two at most. */
const MAX_SPOKEN_STEPS = 2;

function step(kind: StepKind, content: object, ids: Partial<LanguageStepToSave> = {}) {
  return { content, kind, sentenceId: ids.sentenceId ?? null, wordId: ids.wordId ?? null };
}

function rotate<TItem>(items: readonly TItem[]): TItem[] {
  return [...items.slice(1), ...items.slice(0, 1)];
}

/** What a spoken screen copies from its sentence, so it reads and grades without a join. */
export function copySpokenSentence(sentence: {
  romanization?: string | null;
  sentence: string;
  translation: string;
}) {
  return {
    targetText: sentence.sentence,
    ...(isSameText(sentence.sentence, sentence.translation)
      ? {}
      : { translation: sentence.translation }),
    ...(sentence.romanization ? { romanization: sentence.romanization } : {}),
  };
}

function getTipStep({ content, targetLanguage }: LanguageLessonStepsInput) {
  const tip = toStoredGrammarTip({ language: targetLanguage, tip: content.tip });
  return step("explanation", { text: grammarTipText(tip), tip, title: content.tip.title });
}

function getSentenceSteps({
  content,
  learnerLanguage,
  sentenceIds,
  targetLanguage,
}: LanguageLessonStepsInput) {
  const sentences = content.sentences.map((sentence, index) => ({
    ...sentence,
    sentenceId: sentenceIds[index] ?? null,
  }));

  const readingCount = isSameLanguage({ learnerLanguage, targetLanguage })
    ? 0
    : Math.ceil(sentences.length / 2);

  const reading = sentences
    .slice(0, readingCount)
    .map((sentence) => step("reading", {}, { sentenceId: sentence.sentenceId }));

  const listening = sentences
    .slice(readingCount)
    .map((sentence) => step("listening", {}, { sentenceId: sentence.sentenceId }));

  const speaking = sentences
    .flatMap((sentence) =>
      sentence.speakingPrompt && isSentenceToSay(sentence.sentence)
        ? [{ ...sentence, prompt: sentence.speakingPrompt }]
        : [],
    )
    .slice(0, MAX_SPOKEN_STEPS)
    .map((sentence) =>
      step(
        "spokenAnswer",
        { language: targetLanguage, prompt: sentence.prompt, ...copySpokenSentence(sentence) },
        { sentenceId: sentence.sentenceId },
      ),
    );

  return { listening, reading, speaking };
}

function getWritingStep(writing: LanguageLessonContent["writing"]) {
  const [sampleAnswer] = writing.answers;

  if (!sampleAnswer) {
    return [];
  }

  return [
    step("typedAnswer", {
      acceptedAnswers: writing.answers,
      basis: null,
      keyPoints: writing.keyPoints,
      question: writing.prompt,
      sampleAnswer,
    }),
  ];
}

function getPracticeSteps(practice: LanguageLessonContent["practice"]) {
  return practice.map((item) =>
    step("fillBlank", {
      answers: [item.answer],
      distractors: item.distractors,
      feedback: item.feedback,
      template: item.template,
      ...(item.question ? { question: item.question } : {}),
    }),
  );
}

export function listLessonSentences(
  content: LanguageLessonContent,
  conversation: ReturnType<typeof buildLanguageActivities>["conversation"],
) {
  const extra =
    conversation.content?.flatMap(({ sentence }) =>
      content.sentences.includes(sentence) ? [] : [sentence],
    ) ?? [];

  return [...content.sentences, ...extra];
}

function activityStep(content: object | null) {
  return content ? [step("activity", content)] : [];
}

/**
 * The pattern table follows the tip it practices, and the conversation comes once the learner has heard
 * the lesson's sentences, before they say any.
 */
export function buildLanguageLessonSteps(input: LanguageLessonStepsInput): LanguageStepToSave[] {
  const { content, wordIds } = input;
  const wordStepIds = wordIds.map((wordId) => ({ wordId }));
  const sentenceSteps = getSentenceSteps(input);
  const { conversation, patternTable } = buildLanguageActivities(input);
  const sentences = listLessonSentences(content, conversation);

  const replies =
    conversation.content?.flatMap(({ content: turn, sentence }) => {
      const sentenceId = input.sentenceIds[sentences.indexOf(sentence)];
      return sentenceId ? [step("reply", turn, { sentenceId })] : [];
    }) ?? [];

  const steps = [
    ...wordStepIds.map((ids) => step("vocabulary", {}, ids)),
    ...rotate(wordStepIds).map((ids) => step("translation", {}, ids)),
    getTipStep(input),
    ...activityStep(patternTable.content),
    ...getPracticeSteps(content.practice),
    ...sentenceSteps.reading,
    ...sentenceSteps.listening,
    ...(replies.length === conversation.content?.length ? replies : []),
    ...sentenceSteps.speaking,
    ...getWritingStep(content.writing),
    step("summary", { ideas: content.summary.map((text) => ({ text })) }),
  ];

  return steps.flatMap((candidate) => {
    const parsed = safeParseStepContent(candidate.kind, candidate.content);
    return parsed.success ? [{ ...candidate, content: parsed.data }] : [];
  });
}
