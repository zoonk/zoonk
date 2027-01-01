import { withoutBold } from "@zoonk/utils/bold-parts";
import { compareLists } from "./compare-lists";

type Texts = { after: string; before: string };

export type TextPart = { kind: "added" | "kept" | "removed"; text: string };

const SENTENCES = new Intl.Segmenter(undefined, { granularity: "sentence" });
const WORDS = new Intl.Segmenter(undefined, { granularity: "word" });

/** An edit still reads in place up to this many words, and up to this share of its sentence. */
const SMALL_EDIT = { share: 0.5, words: 4 };

function toSentences(text: string): string[] {
  return [...SENTENCES.segment(text)].map(({ segment }) => segment);
}

/** Bold can hold several sentences but never a line break, so a line keeps both of its marks. */
function toLines(text: string): string[] {
  return text.split(/(?<=\n)/u);
}

function toWords(text: string): string[] {
  return [...WORDS.segment(text)].map(({ segment }) => segment);
}

function countWords(text: string): number {
  return [...WORDS.segment(text)].filter(({ isWordLike }) => isWordLike).length;
}

/** What people read, in pieces. Bold stays when nothing else changed. */
function toPieces({ after, before }: Texts): { after: string[]; before: string[] } {
  const plain = { after: withoutBold(after), before: withoutBold(before) };

  return plain.after === plain.before
    ? { after: toLines(after), before: toLines(before) }
    : { after: toSentences(plain.after), before: toSentences(plain.before) };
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

    // Only its bold changed, and a mark inside it would split its `**` in two.
    if (withoutBold(was) === withoutBold(sentence)) {
      return replaceWhole(was, sentence);
    }

    return markInPlace(was, sentence) ?? replaceWhole(was, sentence);
  });
}

type SentenceRun = { parts: TextPart[]; stays: boolean };

/** The texts' sentences in order, in runs that stayed and runs that changed. */
function compareSentences(texts: Texts): SentenceRun[] {
  const runs = compareLists({
    ...toPieces(texts),
    isSame: (left, right) => left.trim() === right.trim(),
  });

  return runs.flatMap(({ kind, values }, index): SentenceRun[] => {
    const next = runs[index + 1];

    if (kind === "removed") {
      const added = next?.kind === "added" ? next.values : [];
      return [{ parts: compareRun(values, added), stays: false }];
    }

    if (kind === "added") {
      const isDrawn = runs[index - 1]?.kind === "removed";
      return isDrawn ? [] : [{ parts: compareRun([], values), stays: false }];
    }

    return [{ parts: [{ kind, text: values.join("") }], stays: true }];
  });
}

/**
 * A text's change as someone can read it: sentence by sentence, with one small edit marked where it
 * is and anything larger as the whole new sentence and the whole old one. `isWhole` never marks
 * inside, for what's read as one thing, such as an address. `isBrief` leaves out the sentences that
 * stay.
 */
export function compareText({
  isBrief = false,
  isWhole = false,
  ...texts
}: Texts & { isBrief?: boolean; isWhole?: boolean }): TextPart[] {
  const isNew = texts.before === "" || texts.after === "";

  if ((isWhole || isNew) && texts.after !== texts.before) {
    return replaceWhole(texts.before, texts.after);
  }

  const runs = compareSentences(texts);
  const isSame = runs.every((run) => run.stays);
  return runs.flatMap(({ parts, stays }) => (isBrief && stays && !isSame ? [] : parts));
}

/** The first sentence that changed, as it reads now, or as it read when it only went away. */
export function findChangedSentence(texts: Texts): string {
  const changed = compareSentences(texts).find((run) => !run.stays);
  const parts = changed?.parts ?? [];
  const now = parts.filter((part) => part.kind !== "removed");
  const shown = now.length > 0 ? now : parts;

  return withoutBold(shown.map((part) => part.text).join("") || texts.after).trim();
}
