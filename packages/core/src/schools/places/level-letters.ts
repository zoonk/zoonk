import { type Scale } from "./place-schema";
import { type MarkValue } from "./scale-values";

export type LevelLetter = { key: string; letter: string; word: string };

function startOf(word: string, length: number): string {
  return Array.from(new Intl.Segmenter().segment(word), ({ segment }) => segment)
    .slice(0, length)
    .join("")
    .trim();
}

/** The first letter, and one more until no other word starts the same way. A word with nothing left is itself. */
function toLetter(word: string, others: readonly string[]): string {
  const isAlone = (start: string, length: number) =>
    others.every(
      (other) => startOf(other, length).toLocaleLowerCase() !== start.toLocaleLowerCase(),
    );

  const starts = Array.from({ length: word.length }, (_, index) => ({
    length: index + 1,
    start: startOf(word, index + 1),
  }));

  const start = starts.find((one) => isAlone(one.start, one.length))?.start ?? word;
  return start === word ? word : start.charAt(0).toLocaleUpperCase() + start.slice(1);
}

/** Each level by its word and by a letter of its own, the best first. Nobody types the letter. */
export function listLetters({
  language,
  scale,
}: {
  language: string;
  scale: Scale | null;
}): LevelLetter[] {
  if (scale?.kind !== "levels") {
    return [];
  }

  const levels = scale.levels
    .toReversed()
    .map(({ key, label }) => ({
      key,
      word: (label[language] ?? Object.values(label)[0] ?? key).trim(),
    }));

  return levels.map(({ key, word }) => ({
    key,
    letter: toLetter(
      word,
      levels.flatMap((other) => (other.key === key ? [] : other.word)),
    ),
    word,
  }));
}

/** Null for a mark that isn't one of these levels. */
export function findLetter({
  language,
  scale,
  value,
}: Parameters<typeof listLetters>[0] & { value: MarkValue }): LevelLetter | null {
  return listLetters({ language, scale }).find(({ key }) => key === value) ?? null;
}

/** The key under a paper's table. A school that marks with letters already has nothing to explain. */
export function toLetterKey(
  scales: readonly (Scale | null)[],
  language: string,
): { code: string; label: string }[] {
  const said = scales
    .flatMap((scale) => listLetters({ language, scale }))
    .filter(({ letter, word }) => letter !== word)
    .map(({ letter, word }) => ({ code: letter, label: word }));

  return [...new Map(said.map((one) => [`${one.code}:${one.label}`, one])).values()];
}
