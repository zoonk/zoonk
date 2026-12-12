import { isDeepStrictEqual } from "node:util";
import { type QuestionFormat } from "./extract-question-formats";
import { isSameFormat } from "./format-words";

function isSameStatement(first: QuestionFormat, second: QuestionFormat): boolean {
  return (
    first.document === second.document &&
    first.kind === second.kind &&
    first.passage.trim() === second.passage.trim()
  );
}

/** A fact the copy tied to parts left out, or states as the copy for every part does. */
function fills<T>({ scoped, unscoped }: { scoped: T | null; unscoped: T | null }): boolean {
  return scoped === null || isDeepStrictEqual(scoped, unscoped);
}

function asksSameThing({ scoped, unscoped }: { scoped: QuestionFormat; unscoped: QuestionFormat }) {
  return !scoped.description || !unscoped.description || isSameFormat(scoped, unscoped);
}

function withSortedSections(format: QuestionFormat): QuestionFormat {
  return { ...format, sections: format.sections.toSorted() };
}

/**
 * The same format again. With the same parts, only an identical entry is: one sentence can state two
 * formats of one kind ("8 single-answer and 2 select-all questions"). A copy tied to parts repeats
 * the copy for every part (no `sections`) when it states nothing that copy doesn't: a format for
 * every part that leaves out a fact the scoped one states (one answer, where the scoped one picks
 * several), or asks something else (completing a table, where the scoped one labels a diagram), is a
 * format of its own. Copies of one passage tied to different parts are each part's own.
 */
function isRepeat({ kept, next }: { kept: QuestionFormat; next: QuestionFormat }): boolean {
  if (isDeepStrictEqual(withSortedSections(kept), withSortedSections(next))) {
    return true;
  }

  const [scoped, unscoped] = kept.sections.length > 0 ? [kept, next] : [next, kept];

  return (
    scoped.sections.length > 0 &&
    unscoped.sections.length === 0 &&
    isSameStatement(scoped, unscoped) &&
    asksSameThing({ scoped, unscoped }) &&
    fills({ scoped: scoped.options, unscoped: unscoped.options }) &&
    fills({ scoped: scoped.select, unscoped: unscoped.select }) &&
    fills({ scoped: scoped.entry, unscoped: unscoped.entry }) &&
    fills({ scoped: scoped.count, unscoped: unscoped.count }) &&
    fills({ scoped: scoped.partialCredit, unscoped: unscoped.partialCredit })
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
