import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { writesNumberInDigits } from "@zoonk/ai/tasks/language/language-lesson-rules";
import { getArrangeBankWords } from "../../../player/contracts/arrange-bank-words";
import { parseStepContent } from "../../steps/contract/step-contract";
import { buildLanguageActivities } from "./language-lesson-activities";
import {
  type LanguageStepToSave,
  buildLanguageLessonSteps,
  listLessonSentences,
} from "./language-lesson-steps";

export type LanguageReviewScreen = { kind: string; content: unknown };

type Word = LanguageLessonContent["words"][number];
type Sentence = LanguageLessonContent["sentences"][number];

/** A word as a published lesson stores it, without the writer's respelling or sound tip. */
type ReviewWord = Pick<Word, "distractors" | "note" | "romanization" | "translation" | "word"> &
  Partial<Pick<Word, "pronunciation" | "readingIpa" | "tip">>;

type ReviewSentence = Pick<
  Sentence,
  "distractors" | "explanation" | "sentence" | "translation" | "translationDistractors"
>;

function toOptions({ correct, wrong }: { correct: readonly string[]; wrong: readonly string[] }) {
  return [
    ...correct.map((text) => ({ isCorrect: true, text })),
    ...wrong.map((text) => ({ isCorrect: false, text })),
  ];
}

function toWordScreen({ kind, word }: { kind: string; word: ReviewWord }): LanguageReviewScreen {
  if (kind === "translation") {
    return {
      content: {
        options: toOptions({ correct: [word.word], wrong: word.distractors }),
        prompt: word.translation,
      },
      kind,
    };
  }

  const { note, pronunciation, romanization, tip, translation } = word;

  return {
    content: {
      note,
      pronunciation,
      ...(word.readingIpa === undefined ? {} : { readingIpa: word.readingIpa }),
      romanization,
      tip,
      translation,
      word: word.word,
    },
    kind,
  };
}

export function replyBank({ language, sentence }: { language: string; sentence: ReviewSentence }) {
  const { correctWords, distractors } = getArrangeBankWords({ kind: "reply", language, sentence });
  return { answerTiles: correctWords, extraTiles: distractors };
}

function toSentenceScreen({
  kind,
  sentence,
  language,
  content,
}: {
  kind: string;
  sentence: ReviewSentence;
  language: string;
  content: unknown;
}): LanguageReviewScreen {
  const { explanation } = sentence;

  if (kind === "reply") {
    return {
      content: {
        ...parseStepContent("reply", content),
        ...replyBank({ language, sentence }),
        answer: sentence.sentence,
        explanation,
      },
      kind,
    };
  }

  if (kind === "reading") {
    const { distractors, translation } = sentence;

    return {
      content: {
        answer: sentence.sentence,
        explanation,
        extraTiles: distractors,
        prompt: translation,
      },
      kind,
    };
  }

  return {
    content: {
      answer: sentence.translation,
      audio: sentence.sentence,
      explanation,
      extraTiles: sentence.translationDistractors,
    },
    kind,
  };
}

function readExplanation(content: unknown) {
  const { text, tip, title } = parseStepContent("explanation", content);
  return tip ? { steps: tip.steps, title } : { text, title };
}

function toContentScreen(step: {
  kind: LanguageStepToSave["kind"];
  content: unknown;
}): LanguageReviewScreen {
  if (step.kind === "explanation") {
    return { content: readExplanation(step.content), kind: step.kind };
  }

  if (step.kind !== "fillBlank") {
    return { content: step.content, kind: step.kind };
  }

  const { answers, distractors, ...blank } = parseStepContent("fillBlank", step.content);

  return {
    content: { ...blank, options: toOptions({ correct: answers, wrong: distractors }) },
    kind: step.kind,
  };
}

type ReviewScreensParams = {
  content: LanguageLessonContent;
  learnerLanguage: string;
  targetLanguage: string;
};

/** Steps point at words and sentences by position here instead of stored ids. */
function listScreenSteps({ content, learnerLanguage, targetLanguage }: ReviewScreensParams) {
  const sentences = listLessonSentences(
    content,
    buildLanguageActivities({ content, targetLanguage }).conversation,
  );

  const steps = buildLanguageLessonSteps({
    content,
    learnerLanguage,
    sentenceIds: sentences.map((_, index) => String(index)),
    targetLanguage,
    wordIds: content.words.map((_, index) => String(index)),
  });

  return steps.map((step) => ({
    sentence: step.sentenceId === null ? undefined : sentences[Number(step.sentenceId)],
    step,
    word: step.wordId === null ? undefined : content.words[Number(step.wordId)],
  }));
}

function isTileSentence(step: LanguageStepToSave): boolean {
  return step.kind === "reply" || step.kind === "reading" || step.kind === "listening";
}

/**
 * The screens a lesson's content becomes, as learners see them: what a reviewer checks and numbers
 * its problems by.
 */
export function listLanguageReviewScreens(params: ReviewScreensParams): LanguageReviewScreen[] {
  return listScreenSteps(params).map(({ sentence, step, word }) => {
    if (word) {
      return toWordScreen({ kind: step.kind, word });
    }

    if (sentence && isTileSentence(step)) {
      return toSentenceScreen({
        content: step.content,
        kind: step.kind,
        language: params.targetLanguage,
        sentence,
      });
    }

    return toContentScreen(step);
  });
}

export function listStoredLanguageReviewScreens(
  language: string,
  steps: readonly {
    kind: LanguageStepToSave["kind"];
    content: unknown;
    word: ReviewWord | null;
    sentence: ReviewSentence | null;
  }[],
): LanguageReviewScreen[] {
  return steps.map(({ content, kind, sentence, word }) => {
    if (word) {
      return toWordScreen({ kind, word });
    }

    if (sentence && (kind === "reply" || kind === "reading" || kind === "listening")) {
      return toSentenceScreen({ content, kind, language, sentence });
    }

    return toContentScreen({ content, kind });
  });
}

/** The screens (by index) where the learner builds, from tiles, a sentence with a number in digits. */
export function listDigitTileScreens(
  params: ReviewScreensParams,
): { screen: number; sentence: string }[] {
  return listScreenSteps(params).flatMap(({ sentence, step }, screen) =>
    sentence &&
    isTileSentence(step) &&
    (writesNumberInDigits(sentence.sentence) || writesNumberInDigits(sentence.translation))
      ? [{ screen, sentence: sentence.sentence }]
      : [],
  );
}
