import {
  NO_SPACE_SCRIPT,
  normalizePunctuation,
  segmentLearnerWords,
  segmentWords,
  stripPunctuation,
} from "./string";

export type DistractorShape = "any" | "single-learner-word" | "single-word";

function getNormalizedText(text: string): string | null {
  const normalizedText = normalizePunctuation(text).trim();

  return normalizedText || null;
}

/** Accents stay: they tell words apart, like the tones of Vietnamese "ma", "má" and "mà". */
export function normalizeDistractorKey(text: string): string {
  return stripPunctuation(text.normalize("NFC")).toLowerCase().replaceAll(/\s+/gu, " ").trim();
}

/** Each word of a text, as `normalizeDistractorKey` compares it. */
export function listWordKeys(text: string): string[] {
  return segmentWords(text)
    .map((word) => normalizeDistractorKey(word))
    .filter(Boolean);
}

/** "ありがとうございます" is one word to a learner, whatever pieces a segmenter cuts it into. */
const MAX_WORD_PIECES = 3;

function isUnspacedWord({ text, words }: { text: string; words: readonly string[] }): boolean {
  return NO_SPACE_SCRIPT.test(text) && !text.includes(" ") && words.length <= MAX_WORD_PIECES;
}

function hasSupportedShape(params: { distractor: string; shape: DistractorShape }): boolean {
  if (params.shape === "any") {
    return true;
  }

  const words =
    params.shape === "single-learner-word"
      ? segmentLearnerWords(params.distractor)
      : segmentWords(params.distractor);

  return words.length === 1 || isUnspacedWord({ text: params.distractor, words });
}

export function sanitizeDistractors(params: {
  distractors: string[];
  input: string;
  shape?: DistractorShape;
}): string[] {
  const shape = params.shape ?? "single-word";
  const inputKey = normalizeDistractorKey(normalizePunctuation(params.input).trim());
  const seenDistractors = new Set<string>();

  return params.distractors.flatMap((distractor) => {
    const normalizedDistractor = getNormalizedText(distractor);

    if (!normalizedDistractor) {
      return [];
    }

    const distractorKey = normalizeDistractorKey(normalizedDistractor);

    if (!distractorKey || distractorKey === inputKey || seenDistractors.has(distractorKey)) {
      return [];
    }

    if (!hasSupportedShape({ distractor: normalizedDistractor, shape })) {
      return [];
    }

    seenDistractors.add(distractorKey);

    return [normalizedDistractor];
  });
}
