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

function withSortedSections(format: QuestionFormat): QuestionFormat {
  return { ...format, sections: format.sections.toSorted() };
}

/**
 * The same format again. With the same parts, only an identical entry is: one sentence can state two
 * formats of one kind ("8 single-answer and 2 select-all questions"). A copy for every part (no
 * `sections`) repeats one tied to parts when no stated fact tells them apart; copies of one passage
 * tied to different parts are each part's own.
 */
function isRepeat({ kept, next }: { kept: QuestionFormat; next: QuestionFormat }): boolean {
  if (isDeepStrictEqual(withSortedSections(kept), withSortedSections(next))) {
    return true;
  }

  const oneScoped = (kept.sections.length === 0) !== (next.sections.length === 0);

  return (
    oneScoped &&
    isSameStatement(kept, next) &&
    agrees(kept.options, next.options) &&
    agrees(kept.select, next.select) &&
    agrees(kept.entry, next.entry) &&
    agrees(kept.count, next.count)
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
