import { diffArrays } from "diff";

export type TextPart = { kind: "added" | "kept" | "removed"; text: string };

const SENTENCES = new Intl.Segmenter(undefined, { granularity: "sentence" });
const WORDS = new Intl.Segmenter(undefined, { granularity: "word" });

/** An edit still reads in place up to this many words, and up to this share of its sentence. */
const SMALL_EDIT = { share: 0.5, words: 4 };

const BOLD = /\*\*(?<words>\S(?:.*?\S)?)\*\*/gu;

function toSentences(text: string): string[] {
  return [...SENTENCES.segment(text)].map(({ segment }) => segment);
}

function toWords(text: string): string[] {
  return [...WORDS.segment(text)].map(({ segment }) => segment);
}

function countWords(text: string): number {
  return [...WORDS.segment(text)].filter(({ isWordLike }) => isWordLike).length;
}

function withoutBold(text: string): string {
  return text.replaceAll(BOLD, "$<words>");
}

/** The texts as people read them. The marks that make words bold show only when nothing else changed. */
function toRead({ after, before }: { after: string; before: string }) {
  const plain = { after: withoutBold(after), before: withoutBold(before) };
  return before !== after && plain.after === plain.before ? { after, before } : plain;
}

function countShared(left: readonly string[], right: readonly string[]): number {
  const different = left.findIndex((word, index) => word !== right[index]);
  return different === -1 ? left.length : different;
}

/**
 * The sentence with one small edit marked where it is: what's between the words both start with and
 * the words both end with. Null when that's more than a small edit, which nobody could read in place.
 */
function markInPlace(before: string, after: string): TextPart[] | null {
  const [was, is] = [toWords(before), toWords(after)];
  const start = countShared(was, is);
  const end = countShared(was.slice(start).toReversed(), is.slice(start).toReversed());
  const removed = was.slice(start, was.length - end).join("");
  const added = is.slice(start, is.length - end).join("");
  const size = Math.max(countWords(removed), countWords(added));
  const sentence = Math.max(countWords(before), countWords(after));

  if (size > SMALL_EDIT.words || size > sentence * SMALL_EDIT.share) {
    return null;
  }

  const parts: TextPart[] = [
    { kind: "kept", text: is.slice(0, start).join("") },
    { kind: "removed", text: removed },
    { kind: "added", text: added },
    { kind: "kept", text: is.slice(is.length - end).join("") },
  ];

  return parts.filter(({ text }) => text !== "");
}

/** What it says now, whole, then what it said. */
function replaceWhole(before: string, after: string): TextPart[] {
  const now = before && !/\s$/u.test(after) ? `${after} ` : after;

  return [
    ...(after ? [{ kind: "added" as const, text: now }] : []),
    ...(before ? [{ kind: "removed" as const, text: before }] : []),
  ];
}

function compareRun(before: readonly string[], after: readonly string[]): TextPart[] {
  if (before.length !== after.length) {
    return replaceWhole(before.join(""), after.join(""));
  }

  return after.flatMap((sentence, index) => {
    const was = before[index] ?? "";
    return markInPlace(was, sentence) ?? replaceWhole(was, sentence);
  });
}

/**
 * A text's change as someone can read it: sentence by sentence, with one small edit marked where it
 * is and anything larger as the whole new sentence and the whole old one. `isWhole` never marks
 * inside, for what's read as one thing, such as an address.
 */
export function compareText({
  isWhole = false,
  ...texts
}: {
  after: string;
  before: string;
  isWhole?: boolean;
}): TextPart[] {
  const { after, before } = toRead(texts);

  if (after === before) {
    return after ? [{ kind: "kept", text: after }] : [];
  }

  if (isWhole) {
    return replaceWhole(before, after);
  }

  const runs = diffArrays(toSentences(before), toSentences(after), {
    comparator: (left, right) => left.trim() === right.trim(),
  });

  return runs.flatMap(({ added, removed, value }, index) => {
    const next = runs[index + 1];
    const previous = runs[index - 1];

    if (removed) {
      return compareRun(value, next?.added ? next.value : []);
    }

    if (added) {
      return previous?.removed ? [] : compareRun([], value);
    }

    return [{ kind: "kept", text: value.join("") }];
  });
}

/** The first sentence that changed, as it reads now, or as it read when it only went away. */
export function findChangedSentence(texts: { after: string; before: string }): string {
  const { after, before } = toRead(texts);

  const runs = diffArrays(toSentences(before), toSentences(after), {
    comparator: (left, right) => left.trim() === right.trim(),
  });

  const changed = runs.find((run) => run.added) ?? runs.find((run) => run.removed);
  return (changed?.value.join("") ?? after).trim();
}
