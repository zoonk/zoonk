import { normalizeHeader, readHeader } from "../../joining/list/column-words";
import { PAST_WORDS, type PastColumn } from "./past-words";

const PAST_COLUMNS: readonly PastColumn[] = ["doneOn", "teacher", "training", "validUntil"];

const BY_WORD: ReadonlyMap<string, PastColumn> = new Map(
  PAST_COLUMNS.flatMap((column) =>
    PAST_WORDS[column].map((word): [string, PastColumn] => [normalizeHeader(word), column]),
  ),
);

/** "Data protection" is a course, and "First aid date" the day of one. */
const ENDS: readonly (readonly [string, PastColumn])[] = [...BY_WORD]
  .filter(([word, column]) => column === "validUntil" || (column === "doneOn" && word !== "data"))
  .toSorted(([a], [b]) => b.length - a.length);

const STARTS = ENDS.filter(([, column]) => column === "validUntil");

/** `title` is the training a column names beside what it holds: "First aid (expires)". */
export type PastHeader = { column: PastColumn; title: string | null };

function readPart(text: string): PastColumn | undefined {
  return BY_WORD.get(normalizeHeader(text));
}

function cutWord(text: string): PastHeader | null {
  const label = normalizeHeader(text);
  const end = ENDS.find(([word]) => label.endsWith(` ${word}`));
  const start = STARTS.find(([word]) => label.startsWith(`${word} `));
  const words = text.trim().split(/\s+/u);

  if (end) {
    const title = words.slice(0, words.length - end[0].split(" ").length).join(" ");
    return { column: end[1], title: title || null };
  }

  return start
    ? { column: start[1], title: words.slice(start[0].split(" ").length).join(" ") || null }
    : null;
}

export function readPastHeader(text: string): PastHeader | null {
  const whole = readPart(text);

  if (whole) {
    return { column: whole, title: null };
  }

  const parts = text
    .split(/[/|()\n:]| [-–—] /u)
    .map((part) => part.trim())
    .filter(Boolean);

  const column = parts.map((part) => readPart(part)).find((part) => part !== undefined);
  const others = parts.filter((part) => readPart(part) === undefined);

  // "Fire safety / Training" names a course, and only "Course / Curso" the column of them.
  if (column === "training" && others.length > 0) {
    return null;
  }

  if (column) {
    return { column, title: others.join(" ") || null };
  }

  // "Hire date" is about who somebody is.
  return readHeader(text) ? null : cutWord(text);
}
