import {
  segmentLearnerWords,
  segmentWords,
  stripPunctuation,
  wordSeparator,
} from "@zoonk/utils/string";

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

/** Matching ignores punctuation, casing, and surrounding whitespace. */
export function matchesAcceptedArrangeWords(
  accepted: AcceptedArrangeWords,
  userWords: string[],
): boolean {
  const userSequenceKey = getSequenceKey({ joiner: accepted.joiner, words: userWords });

  return accepted.sequences.some(
    (words) => getSequenceKey({ joiner: accepted.joiner, words }) === userSequenceKey,
  );
}

type AnswerWords = { placed: string[]; expected: string[] };
type Part = { kind: "right" | "same" | "wrong"; text: string };

/** The verdict and the tiles keep the same longest match. A tie favors the earlier expected word. */
export function alignAnswerWords({
  placed,
  expected,
  normalize,
}: AnswerWords & { normalize: (word: string) => string }): Part[] {
  const words = placed.map((word) => normalize(word));
  const answer = expected.map((word) => normalize(word));
  const width = answer.length + 1;
  const lengths = new Uint32Array((words.length + 1) * width);

  for (let i = words.length - 1; i >= 0; i -= 1) {
    for (let j = answer.length - 1; j >= 0; j -= 1) {
      const cell = i * width + j;

      lengths[cell] =
        words[i] === answer[j]
          ? 1 + (lengths[cell + width + 1] ?? 0)
          : Math.max(lengths[cell + width] ?? 0, lengths[cell + 1] ?? 0);
    }
  }

  const parts: Part[] = [];
  let i = 0;
  let j = 0;

  while (i < words.length || j < answer.length) {
    const cell = i * width + j;
    const given = placed[i];
    const right = expected[j];

    if (given !== undefined && right !== undefined && words[i] === answer[j]) {
      parts.push({ kind: "same", text: right });
      i += 1;
      j += 1;
    } else if (
      given !== undefined &&
      (right === undefined || lengths[cell] === lengths[cell + width])
    ) {
      parts.push({ kind: "wrong", text: given });
      i += 1;
    } else if (right !== undefined) {
      parts.push({ kind: "right", text: right });
      j += 1;
    }
  }

  return parts;
}

export function arrangedWordMarks(words: AnswerWords): boolean[] {
  return alignAnswerWords({ ...words, normalize: normalizeArrangeWord })
    .filter((part) => part.kind !== "right")
    .map((part) => part.kind === "same");
}
