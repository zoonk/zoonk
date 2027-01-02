import { normalizeDistractorKey } from "@zoonk/utils/distractors";
import { segmentLearnerWords, segmentWords } from "@zoonk/utils/string";
import { reportUnplayableStep } from "../../lesson-player/_utils/report-unplayable-step";
import { readWordSounds } from "../../library/language/_utils/tile-romanizations";
import {
  type StepContentByKind,
  parseStepContent,
} from "../../library/steps/contract/step-contract";
import {
  type LessonLanguages,
  type ReadTileWord,
  buildFillBlankOptions,
  buildSentenceWordOptions,
  buildWordBankOptions,
} from "./build-word-bank-options";
import { type ExerciseKind, isExerciseKind } from "./exercise-content";
import { hideMatchPairs } from "./match-order";
import { type ReadingPromptWord, buildReadingPromptWords } from "./reading-prompt-words";
import { stableOrder } from "./stable-order";
import {
  type DistractorWord,
  type TranslationOption,
  buildDistractorWordLookup,
  buildTranslationOptions,
} from "./translation-options";

export { withTileWords } from "./_utils/tile-word";
export type { ReadingPromptWord } from "./reading-prompt-words";
export type { TranslationOption } from "./translation-options";

type SentenceDataInput = {
  id: string;
  sentence: string;
  distractors: string[];
  romanization: string | null;
  audioUrl: string | null;
  translation: string;
  otherSentenceOrders: string[];
  otherTranslationOrders: string[];
  translationDistractors: string[];
  explanation: string | null;
};

type StepDataInput = {
  id: string;
  content: unknown;
  kind: string;
  position: number;
  word: SerializedWord | null;
  sentence: SentenceDataInput | null;
};

export type SerializedWord = {
  id: string;
  word: string;
  translation: string;
  distractors: string[];
  pronunciation: string | null;
  romanization: string | null;
  audioUrl: string | null;
};

type SerializedSentence = {
  id: string;
  sentence: string;
  distractors: string[];
  translation: string;
  /**
   * Always true: a list of right orders never says that another one is wrong, so the server judges
   * it. Apps that ask only when this says so are still in use.
   */
  ordersPending: boolean;
  otherSentenceOrders: string[][];
  otherTranslationOrders: string[][];
  translationDistractors: string[];
  romanization: string | null;
  explanation: string | null;
  audioUrl: string | null;
  /** Its translation is the sentence itself, as in a lesson in the learner's own language, so showing it gives the answer away. */
  readsItself: boolean;
};

/** romanization is null for Latin-script words; never include respelling hints. */
export type WordBankOption = {
  tileWord?: string;
  word: string;
  translation: string | null;
  romanization: string | null;
  audioUrl: string | null;
};

export type SerializedStep<Kind extends ExerciseKind = ExerciseKind> = {
  id: string;
  kind: Kind;
  position: number;
  content: StepContentByKind[Kind];
  word: SerializedWord | null;
  sentence: SerializedSentence | null;
  translationOptions: TranslationOption[];
  vocabularyOptions: SerializedWord[];
  wordBankOptions: WordBankOption[];
  sentenceWordOptions: WordBankOption[];
  readingPromptWords: ReadingPromptWord[];
  fillBlankOptions: WordBankOption[];
  matchColumnsRightItems: string[];
};

function serializeWord(word: SerializedWord): SerializedWord {
  return {
    audioUrl: word.audioUrl,
    distractors: [...word.distractors],
    id: word.id,
    pronunciation: word.pronunciation,
    romanization: word.romanization,
    translation: word.translation,
    word: word.word,
  };
}

function serializeWords(words: SerializedWord[]): SerializedWord[] {
  return words.map((word) => serializeWord(word));
}

export function readsItself(sentence: { sentence: string; translation: string }): boolean {
  return normalizeDistractorKey(sentence.translation) === normalizeDistractorKey(sentence.sentence);
}

/**
 * A sentence's saved answers as the tiles each screen compares: reading the sentence's, listening the
 * translation's. A reply lists none: they were reviewed without its cue, which may ask for one of
 * them ("Dank je", not "Dank u"), so the judge that reads the cue decides.
 */
export function serializeSentenceOrders({
  kind,
  orders,
}: {
  kind: string;
  orders: { otherSentenceOrders: readonly string[]; otherTranslationOrders: readonly string[] };
}): Pick<SerializedSentence, "otherSentenceOrders" | "otherTranslationOrders"> {
  return {
    otherSentenceOrders:
      kind === "reply" ? [] : orders.otherSentenceOrders.map((order) => segmentWords(order)),
    otherTranslationOrders: orders.otherTranslationOrders.map((order) =>
      segmentLearnerWords(order),
    ),
  };
}

function serializeSentence(sentence: SentenceDataInput, kind: ExerciseKind): SerializedSentence {
  return {
    ...serializeSentenceOrders({ kind, orders: sentence }),
    audioUrl: sentence.audioUrl,
    distractors: [...sentence.distractors],
    explanation: sentence.explanation,
    id: sentence.id,
    ordersPending: true,
    readsItself: readsItself(sentence),
    romanization: sentence.romanization,
    sentence: sentence.sentence,
    translation: sentence.translation,
    translationDistractors: [...sentence.translationDistractors],
  };
}

function parseAndOrderContent({
  content,
  kind,
  stepId,
}: {
  content: unknown;
  kind: ExerciseKind;
  stepId: string;
}) {
  if (kind !== "multipleChoice") {
    return parseStepContent(kind, content);
  }

  const parsed = parseStepContent("multipleChoice", content);

  const options = stableOrder({
    items: parsed.options,
    key: `${stepId}:options`,
    text: (option) => option.text,
  });

  return { ...parsed, options };
}

function buildMatchColumnsRightItems(step: SerializedStep): string[] {
  if (step.kind !== "matchColumns") {
    return [];
  }

  const content = parseStepContent("matchColumns", step.content);

  const right = stableOrder({
    items: content.pairs.map((pair) => pair.right),
    key: `${step.id}:matchColumns`,
    text: (label) => label,
  });

  return hideMatchPairs({ pairs: content.pairs, right });
}

function buildStepReadingPromptWords({
  languages,
  step,
  vocabulary,
}: {
  languages: LessonLanguages;
  step: SerializedStep;
  vocabulary: SerializedWord[];
}): ReadingPromptWord[] {
  if (step.kind !== "reading" || !step.sentence) {
    return [];
  }

  return buildReadingPromptWords({
    languages,
    prompt: step.sentence.translation,
    sentence: step.sentence.sentence,
    vocabulary,
  });
}

export function serializeStep(step: StepDataInput): SerializedStep | null {
  if (!isExerciseKind(step.kind)) {
    return null;
  }

  try {
    const content = parseAndOrderContent({
      content: step.content,
      kind: step.kind,
      stepId: step.id,
    });

    return {
      content,
      fillBlankOptions: [],
      id: step.id,
      kind: step.kind,
      matchColumnsRightItems: [],
      position: step.position,
      readingPromptWords: [],
      sentence: step.sentence ? serializeSentence(step.sentence, step.kind) : null,
      sentenceWordOptions: [],
      translationOptions: [],
      vocabularyOptions: [],
      word: step.word ? serializeWord(step.word) : null,
      wordBankOptions: [],
    };
  } catch (error) {
    reportUnplayableStep({ defect: "invalidContent", error, row: step });
    return null;
  }
}

/** How a lesson's lines read each of their words. */
export function readLineSounds(
  sentences: readonly Pick<SentenceDataInput, "romanization" | "sentence">[],
): Map<string, string> {
  return readWordSounds(
    sentences.map(({ romanization, sentence }) => ({ line: sentence, romanization })),
  );
}

export type ExerciseResources = {
  distractorWords: DistractorWord[];
  lessonSentences: SentenceDataInput[];
  lessonWords: SerializedWord[];
  /** Words with more than one reading, a row each, for the tiles of a line that settles it. */
  readTiles?: ReadTileWord[];
};

/** Serializes only supported exercises; malformed content is omitted rather than failing the lesson. */
export function serializeExerciseSteps({
  languages,
  resources,
  steps,
}: {
  languages: LessonLanguages;
  resources: ExerciseResources;
  steps: StepDataInput[];
}): SerializedStep[] {
  const serializedLessonWords = serializeWords(resources.lessonWords);

  // A beginner's wrong choices are the lesson's own words, so they keep their sound and reading too.
  const distractorLookup = buildDistractorWordLookup([
    ...resources.distractorWords,
    ...serializedLessonWords,
  ]);

  const sentenceWordMap = new Map(
    resources.lessonWords.map((word) => [normalizeDistractorKey(word.word), word]),
  );

  const wordSources = {
    distractorWords: resources.distractorWords,
    language: languages.targetLanguage,
    lessonWords: serializedLessonWords,
    lineSounds: readLineSounds(resources.lessonSentences),
    readTiles: resources.readTiles,
    sentenceWordMap,
  };

  return steps.flatMap((raw) => {
    const step = serializeStep(raw);

    if (!step) {
      return [];
    }

    return [
      {
        ...step,
        fillBlankOptions: buildFillBlankOptions({ ...wordSources, step }),
        matchColumnsRightItems: buildMatchColumnsRightItems(step),
        readingPromptWords: buildStepReadingPromptWords({
          languages,
          step,
          vocabulary: serializedLessonWords,
        }),
        sentenceWordOptions: step.sentence
          ? buildSentenceWordOptions({
              ...wordSources,
              romanization: step.sentence.romanization,
              sentence: step.sentence.sentence,
            })
          : [],
        translationOptions: buildTranslationOptions({
          distractorLookup,
          kind: step.kind,
          word: step.word,
        }),
        vocabularyOptions: serializedLessonWords,
        wordBankOptions: buildWordBankOptions({ ...wordSources, languages, step }),
      },
    ];
  });
}
