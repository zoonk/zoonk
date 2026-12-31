import { inReadingScript } from "@zoonk/utils/reading-script";

/** Decomposed, a Korean syllable counts the letters it's written with, as an alphabet's word does. */
function toLetters({ language, text }: { language: string; text: string }): string[] {
  const letters = inReadingScript({ language, script: "Latn", text })
    .normalize("NFD")
    .toLowerCase()
    .match(/[\p{L}\p{N}]\p{M}*/gu);

  return letters ?? [];
}

export function countLetters(input: { language: string; text: string }): number {
  return toLetters(input).length;
}

export function isSameSpelling({
  language,
  one,
  other,
}: {
  language: string;
  one: string;
  other: string;
}): boolean {
  return (
    toLetters({ language, text: one }).join("") === toLetters({ language, text: other }).join("")
  );
}

function countSharedInOrder(one: readonly string[], other: readonly string[]): number {
  let previous = Array.from<number>({ length: other.length + 1 }).fill(0);

  for (const letter of one) {
    const row = [0];

    for (const [index, compared] of other.entries()) {
      row.push(
        letter === compared
          ? (previous[index] ?? 0) + 1
          : Math.max(previous[index + 1] ?? 0, row[index] ?? 0),
      );
    }

    previous = row;
  }

  return previous.at(-1) ?? 0;
}

/** How many letters a word and what was heard for it share, in order, of the longer of the two. */
function shareOfLetters({
  heard,
  language,
  word,
}: {
  heard: string;
  language: string;
  word: string;
}): number {
  const one = toLetters({ language, text: word });
  const other = toLetters({ language, text: heard });
  const longest = Math.max(one.length, other.length);

  return longest === 0 ? 1 : countSharedInOrder(one, other) / longest;
}

/** Under this, what was heard is nothing like the word, however it was written down. */
const SOMETHING_LIKE_IT = 0.4;

/** Whether what was heard in a word's place has something of it, and isn't another word. */
export function soundsSomethingLike(said: { heard: string; language: string; word: string }) {
  return shareOfLetters(said) >= SOMETHING_LIKE_IT;
}

/** Readings of a word that a transcriber got wrong still kept 79% of its letters or more. */
const MOST_LETTERS = 2 / 3;
const SAME_START = 2;
const MOST_OF_THE_SHORTER = 0.6;
/** Longer words that start alike are other words: "konbanwa" isn't "konnichiwa" misheard. */
const SHORT_WORD = 5;

/**
 * Whether what was written for a word could be that word: most of its letters are there, or a
 * transcriber caught how a short one starts and finished it as a likelier word ("dog" for "dock").
 */
export function soundsNear({
  heard,
  language,
  word,
}: {
  heard: string;
  language: string;
  word: string;
}): boolean {
  if (shareOfLetters({ heard, language, word }) > MOST_LETTERS) {
    return true;
  }

  const one = toLetters({ language, text: word });
  const other = toLetters({ language, text: heard });
  const shorter = Math.min(one.length, other.length);

  return (
    shorter <= SHORT_WORD &&
    one.slice(0, SAME_START).join("") === other.slice(0, SAME_START).join("") &&
    countSharedInOrder(one, other) / shorter >= MOST_OF_THE_SHORTER
  );
}

/** How many of a line's letters were heard, in order: a line said with an accent keeps most. */
export function shareOfLineHeard({
  expected,
  heard,
  language,
}: {
  expected: string;
  heard: string;
  language: string;
}): number {
  const line = toLetters({ language, text: expected });

  return line.length === 0
    ? 1
    : countSharedInOrder(line, toLetters({ language, text: heard })) / line.length;
}
