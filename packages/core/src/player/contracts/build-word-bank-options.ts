import { segmentWords, trimPunctuation } from "@zoonk/utils/string";
import { type RomanizedLine, alignLine } from "../../library/language/_utils/tile-romanizations";
import { lineReadingKey } from "../../library/language/_utils/word-reading";
import {
  type StepContentByKind,
  parseStepContent,
  safeParseStepContent,
} from "../../library/steps/contract/step-contract";
import { getTileRomanization } from "./_utils/tile-romanization";
import { type BankSentence, getArrangeBankWords, getReadingBankWords } from "./arrange-bank-words";
import {
  type SerializedStep,
  type SerializedWord,
  type WordBankOption,
} from "./prepare-lesson-data";
import { stableOrder } from "./stable-order";
import { type DistractorWord } from "./translation-options";
import { hideAnswerOrder } from "./word-bank-order";

type WordDataInput = {
  audioUrl: string | null;
  romanization: string | null;
  translation: string;
  word: string;
};

type WordMetadata = Omit<WordBankOption, "word">;

/** Texts with the same key share one Word row and its audio. */
export function normalizeWordKey({ language, word }: { language: string; word: string }): string {
  return trimPunctuation(word).toLocaleLowerCase(language);
}

function splitMultiWordEntries({
  language,
  lessonWord,
}: {
  language: string;
  lessonWord: SerializedWord;
}): [string, WordMetadata][] {
  const wordTokens = lessonWord.word.split(" ").filter(Boolean);

  if (wordTokens.length <= 1) {
    return [];
  }

  const romanizationTokens = lessonWord.romanization?.split(" ").filter(Boolean) ?? [];
  const canSlice = romanizationTokens.length === wordTokens.length;

  return wordTokens.map((token, index) => [
    normalizeWordKey({ language, word: token }),
    {
      audioUrl: null,
      romanization: canSlice ? (romanizationTokens[index] ?? null) : null,
      translation: null,
    },
  ]);
}

function mergeWordMetadata({
  current,
  incoming,
}: {
  current?: WordMetadata;
  incoming: WordMetadata;
}): WordMetadata {
  return {
    audioUrl: incoming.audioUrl ?? current?.audioUrl ?? null,
    romanization: incoming.romanization ?? current?.romanization ?? null,
    translation: current?.translation ?? incoming.translation ?? null,
  };
}

function buildMergedWordMetadataLookup(
  entries: readonly (readonly [string, WordMetadata])[],
): Map<string, WordMetadata> {
  return entries.reduce(
    (lookup, [key, incoming]) =>
      lookup.set(key, mergeWordMetadata({ current: lookup.get(key), incoming })),
    new Map<string, WordMetadata>(),
  );
}

export type ReadTileWord = { audioUrl: string | null; readingKey: string; word: string };

type WordOptionSources = {
  distractorWords: DistractorWord[];
  language: string;
  /**
   * How the lesson's own lines read each word. A word's shared row was written for another lesson,
   * which may spell its sound another way, so it only reads words no line here has.
   */
  lineSounds: ReadonlyMap<string, string>;
  lessonWords: SerializedWord[];
  readTiles?: readonly ReadTileWord[];
  sentenceWordMap: Map<string, WordDataInput>;
};

function buildWordMetadataLookup(params: WordOptionSources): Map<string, WordMetadata> {
  const { language } = params;

  const lessonEntries = params.lessonWords.flatMap((lessonWord) => [
    ...splitMultiWordEntries({ language, lessonWord }),
    [
      normalizeWordKey({ language, word: lessonWord.word }),
      {
        audioUrl: lessonWord.audioUrl,
        romanization: lessonWord.romanization,
        translation: lessonWord.translation,
      },
    ] as const,
  ]);

  const distractorEntries = params.distractorWords.map(
    (word) =>
      [
        normalizeWordKey({ language, word: word.word }),
        { audioUrl: word.audioUrl, romanization: word.romanization, translation: null },
      ] as const,
  );

  const sentenceEntries = [...params.sentenceWordMap.values()].map(
    (word) =>
      [
        normalizeWordKey({ language, word: word.word }),
        {
          audioUrl: word.audioUrl,
          romanization: word.romanization,
          translation: word.translation || null,
        },
      ] as const,
  );

  return buildMergedWordMetadataLookup([
    ...lessonEntries,
    ...distractorEntries,
    ...sentenceEntries,
  ]);
}

/**
 * Reads a tile as `lineSound` when the line it's from says how, since a character can have two
 * readings. A reading with its own row plays that row's clip, or none until it's voiced: the shared
 * clip may say the other one.
 */
function createWordOptionBuilder(
  params: WordOptionSources,
): (word: string, lineSound?: string) => WordBankOption {
  const metadataLookup = buildWordMetadataLookup(params);

  const readings = new Map(
    (params.readTiles ?? []).map((tile) => [
      `${normalizeWordKey({ language: params.language, word: tile.word })}:${tile.readingKey}`,
      tile,
    ]),
  );

  return (word, lineSound) => {
    const key = normalizeWordKey({ language: params.language, word });
    const metadata = metadataLookup.get(key);

    const sound =
      lineSound ?? params.lineSounds.get(trimPunctuation(word)) ?? metadata?.romanization ?? null;

    const read = sound ? readings.get(`${key}:${lineReadingKey(sound)}`) : undefined;

    return {
      audioUrl: read ? read.audioUrl : (metadata?.audioUrl ?? null),
      romanization: getTileRomanization({ romanization: sound, word }),
      translation: metadata?.translation ?? null,
      word,
    };
  };
}

/** Listening distractors are learner-language strings and must not receive target-language enrichment. */
function emptyWordOption(word: string): WordBankOption {
  return { audioUrl: null, romanization: null, translation: null, word };
}

/** Each word with its sound in this line, a word it says twice with each of its own. */
function withLineSounds({
  line,
  words,
}: {
  line: RomanizedLine;
  words: readonly string[];
}): { sound?: string; word: string }[] {
  const sounds = Map.groupBy(alignLine(line) ?? [], ([word]) => word);

  return words.map((word, index) => {
    const key = trimPunctuation(word);
    const earlier = words.slice(0, index).filter((other) => trimPunctuation(other) === key);
    return { sound: sounds.get(key)?.[earlier.length]?.[1], word };
  });
}

/** Uses the same token metadata precedence as reading banks. */
export function buildSentenceWordOptions({
  romanization,
  sentence,
  ...sources
}: WordOptionSources & { romanization: string | null; sentence: string }): WordBankOption[] {
  const buildOption = createWordOptionBuilder(sources);

  return withLineSounds({
    line: { line: sentence, romanization },
    words: segmentWords(sentence),
  }).map(({ sound, word }) => buildOption(word, sound));
}

export type LessonLanguages = { language: string; targetLanguage: string };

function getFillBlankWords(content: StepContentByKind["fillBlank"]): string[] {
  return [...content.answers, ...content.distractors];
}

type BankStep = { content: unknown; kind: string; sentenceId: string | null };

type BankWordsInput = { sentences: ReadonlyMap<string, BankSentence> };

function getReadingTileWords({ sentences, step }: BankWordsInput & { step: BankStep }): string[] {
  const sentence = step.sentenceId ? sentences.get(step.sentenceId) : undefined;

  if ((step.kind !== "reading" && step.kind !== "reply") || !sentence) {
    return [];
  }

  const { correctWords, distractors } = getReadingBankWords(sentence);
  return [...correctWords, ...distractors];
}

function getFillBlankTileWords(step: BankStep): string[] {
  if (step.kind !== "fillBlank") {
    return [];
  }

  const parsed = safeParseStepContent("fillBlank", step.content);
  return parsed.success ? getFillBlankWords(parsed.data) : [];
}

function toBankWords(words: string[]): string[] {
  return words.map((word) => trimPunctuation(word)).filter(Boolean);
}

type BankWordsList = BankWordsInput & { steps: readonly BankStep[] };

/** The target-language words a lesson's reading, reply and fill-in-the-blank tiles show, as their Word rows save them. */
export function listTargetBankWords({ sentences, steps }: BankWordsList): string[] {
  return toBankWords(
    steps.flatMap((step) => [
      ...getReadingTileWords({ sentences, step }),
      ...getFillBlankTileWords(step),
    ]),
  );
}

/** The tile words that get a clip: reading and reply tiles, since fill-in-the-blank tiles stay silent. */
export function listVoicedBankWords({ sentences, steps }: BankWordsList): string[] {
  return toBankWords(steps.flatMap((step) => getReadingTileWords({ sentences, step })));
}

type WordBankConfig = { correctWords: string[]; distractors: string[]; line: RomanizedLine | null };

function getWordBankConfig(
  step: SerializedStep,
  languages: LessonLanguages,
): WordBankConfig | null {
  if (
    (step.kind !== "reading" && step.kind !== "reply" && step.kind !== "listening") ||
    !step.sentence
  ) {
    return null;
  }

  const buildsSentence = step.kind !== "listening";

  return {
    ...getArrangeBankWords({
      kind: step.kind,
      language: buildsSentence ? languages.targetLanguage : languages.language,
      sentence: step.sentence,
    }),
    line: buildsSentence
      ? { line: step.sentence.sentence, romanization: step.sentence.romanization }
      : null,
  };
}

export function buildWordBankOptions({
  languages,
  step,
  ...sources
}: Omit<WordOptionSources, "language"> & {
  languages: LessonLanguages;
  step: SerializedStep;
}): WordBankOption[] {
  const config = getWordBankConfig(step, languages);

  if (!config) {
    return [];
  }

  const { correctWords, distractors, line } = config;
  const words = [...correctWords, ...distractors];

  const tiles = stableOrder({
    items: line
      ? withLineSounds({ line, words })
      : words.map((word) => ({ sound: undefined, word })),
    key: `${step.id}:wordBank`,
    text: ({ word }) => word,
  });

  const buildOption = line
    ? createWordOptionBuilder({ ...sources, language: languages.targetLanguage })
    : emptyWordOption;

  return hideAnswerOrder({
    bank: tiles.map(({ sound, word }) => buildOption(word, sound)),
    screen: step,
  });
}

/**
 * Fill-in-the-blank tiles play no clip: a voice tends to say a wrong option, a near-miss on purpose,
 * as the right phrase, and voicing only the answer would give it away.
 */
export function buildFillBlankOptions({
  step,
  ...sources
}: WordOptionSources & { step: SerializedStep }): WordBankOption[] {
  if (step.kind !== "fillBlank") {
    return [];
  }

  const content = parseStepContent("fillBlank", step.content);
  const buildOption = createWordOptionBuilder(sources);

  const words = stableOrder({
    items: getFillBlankWords(content),
    key: `${step.id}:fillBlank`,
    text: (word) => word,
  });

  return words.map((word) => {
    const option = { ...buildOption(word), audioUrl: null };
    const romanization = content.romanizations?.[word];

    return romanization
      ? { ...option, romanization: getTileRomanization({ romanization, word }) }
      : option;
  });
}
