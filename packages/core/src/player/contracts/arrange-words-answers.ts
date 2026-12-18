import {
  segmentLearnerWords,
  segmentWords,
  stripPunctuation,
  wordSeparator,
} from "@zoonk/utils/string";
import { type AnswerWords, alignAnswerWords } from "./align-answer-words";

const SEQUENCE_SEPARATOR = "\u0000";

export function normalizeArrangeWord(word: string): string {
  return stripPunctuation(word).toLowerCase().trim();
}

/**
 * Text written without spaces reads the same however its tiles split it, so an answer built from
 * a bank split another way, or an order saved with older tiles, is still that sentence.
 */
export type AcceptedArrangeWords = { joiner: string; sequences: string[][] };

function getSequenceKey({ joiner, words }: { joiner: string; words: string[] }): string {
  return words.map((word) => normalizeArrangeWord(word)).join(joiner);
}

export type ArrangeText = { kind: "listening" | "reading" | "reply"; text: string };

/** A reading builds the sentence in the language learned; a listening, its translation in the learner's. */
export function segmentArrangeWords({ kind, text }: ArrangeText): string[] {
  return kind === "listening" ? segmentLearnerWords(text) : segmentWords(text);
}

/** Blank or punctuation-only text has no accepted sequence. */
export function buildAcceptedArrangeWordSequences(
  params: ArrangeText & { otherOrders: string[][] },
): AcceptedArrangeWords {
  const words = segmentArrangeWords(params);
  const joiner = wordSeparator(params.text) ? SEQUENCE_SEPARATOR : "";

  if (words.length === 0) {
    return { joiner, sequences: [] };
  }

  const sequences = new Map<string, string[]>();

  for (const order of [words, ...params.otherOrders]) {
    const key = getSequenceKey({ joiner, words: order });

    if (!sequences.has(key)) {
      sequences.set(key, order);
    }
  }

  return { joiner, sequences: [...sequences.values()] };
}

function findAcceptedSequence(accepted: AcceptedArrangeWords, userWords: string[]): number {
  const userSequenceKey = getSequenceKey({ joiner: accepted.joiner, words: userWords });

  return accepted.sequences.findIndex(
    (words) => getSequenceKey({ joiner: accepted.joiner, words }) === userSequenceKey,
  );
}

/** Matching ignores punctuation, casing, and surrounding whitespace. */
export function matchesAcceptedArrangeWords(
  accepted: AcceptedArrangeWords,
  userWords: string[],
): boolean {
  return findAcceptedSequence(accepted, userWords) !== -1;
}

/**
 * The accepted answer the learner's words build, written as the accepted list writes it (its own
 * capitals and punctuation), or null when they build none.
 */
export function getAcceptedArrangeWordsText(
  params: ArrangeText & { otherOrders: string[][]; userWords: string[] },
): string | null {
  const accepted = buildAcceptedArrangeWordSequences(params);
  const index = findAcceptedSequence(accepted, params.userWords);

  if (index === -1) {
    return null;
  }

  return index === 0
    ? params.text
    : (accepted.sequences[index]?.join(wordSeparator(params.text)) ?? null);
}

export function arrangedWordMarks(words: AnswerWords): boolean[] {
  return alignAnswerWords({ ...words, normalize: normalizeArrangeWord })
    .filter((part) => part.kind !== "right")
    .map((part) => part.kind === "same");
}
