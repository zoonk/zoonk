import { type WritingEvidence } from "@zoonk/ai/tasks/grading/grade-essay";

function exactStart(text: string, quote: string | null): number | null {
  if (!quote?.trim()) {
    return null;
  }

  const start = text.indexOf(quote);
  return start !== -1 && !text.includes(quote, start + 1) ? start : null;
}

const SPACE_BESIDE_PUNCTUATION = /(?<=[\p{P}\p{S}]) | (?=[\p{P}\p{S}])/gu;

/**
 * Doubled spaces and spaces around punctuation come from typing an answer the exam takes by hand.
 * One between two words is spelling, as in "porque" and "por que".
 */
function ignoreTypingSpaces(text: string) {
  return text.trim().replaceAll(/\s+/gu, " ").replaceAll(SPACE_BESIDE_PUNCTUATION, "");
}

export function verifyWritingErrors(eligible: string, errors: WritingEvidence["errors"]) {
  const candidates = errors.flatMap((error) => {
    const start = exactStart(eligible, error.quote);

    return start !== null &&
      error.correction.trim() &&
      error.kind.trim() &&
      ignoreTypingSpaces(error.correction) !== ignoreTypingSpaces(error.quote)
      ? [{ ...error, start }]
      : [];
  });

  const unique = [...new Map(candidates.map((error) => [JSON.stringify(error), error])).values()];

  return unique
    .filter(
      (error) =>
        !unique.some(
          (other) =>
            other !== error &&
            other.start < error.start + error.quote.length &&
            error.start < other.start + other.quote.length,
        ),
    )
    .toSorted((first, second) => first.start - second.start);
}
