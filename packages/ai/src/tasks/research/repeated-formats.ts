import { isDeepStrictEqual } from "node:util";
import { type QuestionFormat } from "./extract-question-formats";

function isSameStatement(first: QuestionFormat, second: QuestionFormat): boolean {
  return (
    first.document === second.document &&
    first.kind === second.kind &&
    first.passage.trim() === second.passage.trim()
  );
}

function agrees<T>(first: T | null, second: T | null): boolean {
  return first === null || second === null || isDeepStrictEqual(first, second);
}

function isSameSections(first: QuestionFormat, second: QuestionFormat): boolean {
  return isDeepStrictEqual(first.sections.toSorted(), second.sections.toSorted());
}

/**
 * The same format again: one listed for every part (no `sections`) or for the same parts, with no
 * fact that tells it apart. Copies of one passage tied to different parts are each part's own.
 */
function isRepeat({ kept, next }: { kept: QuestionFormat; next: QuestionFormat }): boolean {
  const covers =
    kept.sections.length === 0 || next.sections.length === 0 || isSameSections(kept, next);

  return (
    covers &&
    isSameStatement(kept, next) &&
    agrees(kept.options, next.options) &&
    agrees(kept.select, next.select) &&
    agrees(kept.entry, next.entry)
  );
}

/** The copy tied to parts, with the facts only the other copy stated. */
function merge({ kept, next }: { kept: QuestionFormat; next: QuestionFormat }): QuestionFormat {
  const [base, other] =
    kept.sections.length === 0 && next.sections.length > 0 ? [next, kept] : [kept, next];

  const counted = base.count === null ? other : base;
  const marked = base.partialCredit === null ? other : base;

  return {
    ...base,
    count: counted.count,
    countPassage: counted.countPassage,
    description: base.description || other.description,
    entry: base.entry ?? other.entry,
    markingPassage: marked.markingPassage,
    options: base.options ?? other.options,
    partialCredit: marked.partialCredit,
    select: base.select ?? other.select,
  };
}

/**
 * One entry per format and passage. The formats read sometimes lists a format twice, once for
 * every part and once for its own, and code weighs each listed format as one of the exam's.
 */
export function mergeRepeatedFormats(formats: readonly QuestionFormat[]): QuestionFormat[] {
  const merged: QuestionFormat[] = [];

  for (const next of formats) {
    const at = merged.findIndex((kept) => isRepeat({ kept, next }));
    const kept = merged[at];

    if (kept) {
      merged[at] = merge({ kept, next });
    } else {
      merged.push(next);
    }
  }

  return merged;
}
