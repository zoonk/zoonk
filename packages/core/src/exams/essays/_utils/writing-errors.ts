import { type WritingEvidence } from "@zoonk/ai/tasks/grading/grade-essay";

function exactStart(text: string, quote: string | null): number | null {
  if (!quote?.trim()) {
    return null;
  }

  const start = text.indexOf(quote);
  return start !== -1 && !text.includes(quote, start + 1) ? start : null;
}

const ENGLISH_KIND =
  /\b(?:agreement|capitali[sz]ation|comma|grammar|missing|punctuation|spelling|tense|word|wrong)\b/iu;

/**
 * The grader sometimes names an error as its English prompt does, whatever the learner's language.
 * The correction stands without its name, so one the learner can't read is left out.
 */
export function withReadableKinds<Grade extends { errors: { kind: string }[] }>(
  grade: Grade,
  language: string,
): Grade {
  if (language === "en") {
    return grade;
  }

  return {
    ...grade,
    errors: grade.errors.map((error) =>
      ENGLISH_KIND.test(error.kind) ? { ...error, kind: "" } : error,
    ),
  };
}

export function verifyWritingErrors(eligible: string, errors: WritingEvidence["errors"]) {
  const candidates = errors.flatMap((error) => {
    const start = exactStart(eligible, error.quote);

    return start !== null &&
      error.correction.trim() &&
      error.kind.trim() &&
      error.correction !== error.quote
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
