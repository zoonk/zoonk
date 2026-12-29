import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { type LanguageLessonPlace } from "@zoonk/ai/tasks/language/language-lesson-stage";
import { type StepKind } from "@zoonk/db";
import { type MultipleChoiceStepContent } from "../../steps/contract/language-exercises";
import { safeParseStepContent } from "../../steps/contract/step-contract";
import { grammarTipText, isSameText, toStoredGrammarTip } from "./grammar-tip";
import { buildLanguageActivities } from "./language-lesson-activities";
import { listSentenceUses } from "./sentence-uses";

export type LanguageStepToSave = {
  kind: StepKind;
  content: object;
  wordId: string | null;
  sentenceId: string | null;
};

type LanguageLessonStepsInput = {
  content: LanguageLessonContent;
  place: LanguageLessonPlace;
  /** How a phrase the lesson shows is read, for a choice whose options carry their own reading. */
  romanizationOf?: (text: string) => string | null;
  sentenceIds: readonly string[];
  wordIds: readonly string[];
};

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

function getTipStep({ content, place }: LanguageLessonStepsInput) {
  const tip = toStoredGrammarTip({ language: place.targetLanguage, tip: content.tip });
  return step("explanation", { text: grammarTipText(tip), tip, title: content.tip.title });
}

function getSentenceSteps({ content, place, sentenceIds }: LanguageLessonStepsInput) {
  const { built, heard, said } = listSentenceUses({ content, place });

  const idOf = ({ sentence }: { sentence: string }) => ({
    sentenceId:
      sentenceIds[content.sentences.findIndex((row) => row.sentence === sentence)] ?? null,
  });

  return {
    listening: heard.map((sentence) => step("listening", {}, idOf(sentence))),
    reading: built.map((sentence) => step("reading", {}, idOf(sentence))),
    speaking: said.map((sentence) =>
      step(
        "spokenAnswer",
        {
          language: place.targetLanguage,
          prompt: sentence.speakingPrompt,
          ...copySpokenSentence(sentence),
        },
        idOf(sentence),
      ),
    ),
  };
}

/** The text's own row: its clip is the whole text read out. */
function toPassageSentence({
  passage,
}: LanguageLessonContent): LanguageLessonContent["sentences"][number][] {
  return passage
    ? [
        {
          distractors: [],
          explanation: passage.feedback,
          romanization: null,
          sentence: passage.text,
          speakingPrompt: null,
          translation: passage.translation,
          translationDistractors: [],
        },
      ]
    : [];
}

function toChoices({
  answer,
  distractors,
  feedback,
  romanizationOf = () => null,
}: {
  answer: string;
  distractors: readonly string[];
  feedback: string;
  romanizationOf?: (text: string) => string | null;
}): MultipleChoiceStepContent["options"] {
  return [answer, ...distractors].map((text, index) => {
    const romanization = romanizationOf(text);

    return {
      feedback,
      id: String(index),
      isCorrect: index === 0,
      ...(romanization ? { romanization } : {}),
      text,
    };
  });
}

function getPassageStep({ content, sentenceIds }: LanguageLessonStepsInput, position: number) {
  const { passage } = content;

  return passage
    ? [
        step(
          "multipleChoice",
          { context: passage.text, options: toChoices(passage), question: passage.question },
          { sentenceId: sentenceIds[position] ?? null },
        ),
      ]
    : [];
}

function getMomentSteps({ content, romanizationOf }: LanguageLessonStepsInput) {
  return (content.moments ?? [])
    .filter(({ distractors }) => distractors.length > 0)
    .map((item) =>
      step("multipleChoice", {
        options: toChoices({ ...item, romanizationOf }),
        question: item.moment,
      }),
    );
}

/** A right answer may be typed in the language's romanization; the script's own is what it's shown. */
function getWritingStep({ writing }: LanguageLessonContent) {
  const [sampleAnswer] = writing?.answers ?? [];

  if (!writing || !sampleAnswer) {
    return [];
  }

  return [
    step("typedAnswer", {
      acceptedAnswers: [
        ...writing.answers,
        ...(writing.romanization ? [writing.romanization] : []),
      ],
      basis: null,
      keyPoints: writing.keyPoints,
      question: writing.prompt,
      sampleAnswer,
    }),
  ];
}

/** The sentence's reading, with the blank's own cut out of it by the screen. */
function getBlankRomanizations({
  item: { answer, romanization, template },
  romanizationOf,
}: {
  item: LanguageLessonContent["practice"][number];
  romanizationOf?: (text: string) => string | null;
}) {
  const read = romanizationOf?.(answer);

  return romanization && read
    ? { romanizations: { [answer]: read, [template.replace("[BLANK]", answer)]: romanization } }
    : {};
}

function getPracticeSteps({ content, romanizationOf }: LanguageLessonStepsInput) {
  return content.practice.map((item) =>
    step("fillBlank", {
      answers: [item.answer],
      distractors: item.distractors,
      feedback: item.feedback,
      ...getBlankRomanizations({ item, romanizationOf }),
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

  return [...content.sentences, ...extra, ...toPassageSentence(content)];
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

  const { conversation, patternTable } = buildLanguageActivities({
    content,
    targetLanguage: input.place.targetLanguage,
  });

  const sentences = listLessonSentences(content, conversation);

  const replies =
    conversation.content?.flatMap(({ content: turn, sentence }) => {
      const sentenceId = input.sentenceIds[sentences.indexOf(sentence)];
      return sentenceId ? [step("reply", turn, { sentenceId })] : [];
    }) ?? [];

  const steps = [
    ...wordStepIds.map((ids) => step("vocabulary", {}, ids)),
    ...rotate(wordStepIds).map((ids) => step("translation", {}, ids)),
    ...getPassageStep(input, sentences.length - 1),
    getTipStep(input),
    ...activityStep(patternTable.content),
    ...getMomentSteps(input),
    ...getPracticeSteps(input),
    ...sentenceSteps.reading,
    ...sentenceSteps.listening,
    ...(replies.length === conversation.content?.length ? replies : []),
    ...sentenceSteps.speaking,
    ...getWritingStep(content),
    step("summary", { ideas: content.summary.map((text) => ({ text })) }),
  ];

  return steps.flatMap((candidate) => {
    const parsed = safeParseStepContent(candidate.kind, candidate.content);
    return parsed.success ? [{ ...candidate, content: parsed.data }] : [];
  });
}
