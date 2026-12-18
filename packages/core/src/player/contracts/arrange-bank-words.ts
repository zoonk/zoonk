import { sanitizeDistractors } from "@zoonk/utils/distractors";
import { segmentLearnerWords, segmentWords, stripPunctuation } from "@zoonk/utils/string";

const WORD_BANK_DISTRACTOR_LIMIT = 4;
const REPLY_BANK_LIMIT = 8;
const REPLY_DISTRACTOR_LIMIT = 3;

export type BankSentence = { distractors: string[]; sentence: string };

/**
 * Distractor tiles keep the case they are written in: it is part of the spelling ("Hund", "Sie",
 * "I"), and one that could start the sentence keeps the capital the real first word has.
 */
export function getReadingBankWords(sentence: BankSentence) {
  return {
    correctWords: segmentWords(sentence.sentence),
    distractors: sanitizeDistractors({
      distractors: sentence.distractors,
      input: sentence.sentence,
      shape: "single-word",
    }),
  };
}

function removeCanonicalWordCollisions({
  correctWords,
  distractors,
  language,
}: {
  correctWords: string[];
  distractors: string[];
  language: string;
}): string[] {
  const toKey = (word: string) => stripPunctuation(word).toLocaleLowerCase(language).trim();
  const canonicalWordKeys = new Set(correctWords.map((word) => toKey(word)));

  return distractors.filter((word) => !canonicalWordKeys.has(toKey(word)));
}

export type ArrangeBankSentence = BankSentence & {
  translation: string;
  translationDistractors: string[];
};

/**
 * The tiles a reading or listening bank shows: the words of the text it builds (a reading's sentence,
 * a listening's translation) and the distractors mixed in, in `language`, the text's language.
 */
export function getArrangeBankWords({
  kind,
  language,
  sentence,
}: {
  kind: "listening" | "reading" | "reply";
  language: string;
  sentence: ArrangeBankSentence;
}): { correctWords: string[]; distractors: string[] } {
  const words =
    kind === "listening"
      ? {
          correctWords: segmentLearnerWords(sentence.translation),
          distractors: sanitizeDistractors({
            distractors: sentence.translationDistractors,
            input: sentence.translation,
            shape: "single-learner-word",
          }),
        }
      : getReadingBankWords(sentence);

  return {
    correctWords: words.correctWords,
    distractors: removeCanonicalWordCollisions({ ...words, language }).slice(
      0,
      kind === "reply"
        ? Math.min(
            REPLY_DISTRACTOR_LIMIT,
            Math.max(0, REPLY_BANK_LIMIT - words.correctWords.length),
          )
        : WORD_BANK_DISTRACTOR_LIMIT,
    ),
  };
}
