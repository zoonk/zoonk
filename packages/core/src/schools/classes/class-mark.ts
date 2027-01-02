const MOST_LETTERS = 4;
const LETTERS_OF_ONE_WORD = 2;

/** An hour of the timetable tells a class apart by itself, whatever is taught in it. */
const IS_AN_HOUR = /^(?:block|hour|period)$/iu;
const HAS_DIGIT = /\p{N}/u;
const IS_NUMBER = /^\p{N}+$/u;
/** "10A" and "B12" wherever they are, and "7b" at the end, since "6e" at the start is only the grade. */
const IS_WHOLE_NAME = /^(?:\p{N}{1,2}\p{Lu}|\p{Lu}\p{N}{1,3})$/u;
const IS_WHOLE_ENDING = /^\p{N}{1,2}\p{Ll}$/u;
/** "série", "année" or "grade", which every class of the school says. */
const IS_LOWER_CASE = /^\p{Ll}+$/u;

const toLetters = (text: string) => text.match(/./gsu) ?? [];
const cut = (text: string, most: number) => toLetters(text).slice(0, most).join("");
const count = (text: string) => toLetters(text).length;
const shorten = (word: string) => (HAS_DIGIT.test(word) ? word : cut(word, 1).toUpperCase());

/** What tells a class apart first: its numbers, then its last word, then its first. */
function rank({ index, last, part }: { index: number; last: number; part: string }): number {
  if (HAS_DIGIT.test(part)) {
    return 0;
  }

  if (index === last) {
    return 1;
  }

  return index === 0 ? 2 : 3;
}

function keepWhatFits(parts: readonly string[]): string {
  const ranked = parts
    .map((part, index) => ({ index, part, rank: rank({ index, last: parts.length - 1, part }) }))
    .toSorted((a, b) => a.rank - b.rank || a.index - b.index);

  const kept: typeof ranked = [];

  for (const one of ranked) {
    if (count([...kept, one].map(({ part }) => part).join("")) <= MOST_LETTERS) {
      kept.push(one);
    }
  }

  return kept
    .toSorted((a, b) => a.index - b.index)
    .map(({ part }) => part)
    .join("");
}

/**
 * A class's name for its circle, as short as a teacher says it: "7B", "3ªA" for "3ª série A". The phone apps follow
 * the same table, `class-marks.json`.
 */
export function getClassMark(name: string): string {
  const joined = name.replaceAll(/\s+/gu, "");

  if (count(joined) <= MOST_LETTERS) {
    return joined;
  }

  const words = name.split(/[\s\p{Pd}/,()|:]+/u).filter(Boolean);

  const whole =
    words.find((word) => IS_WHOLE_NAME.test(word)) ??
    words.slice(-1).find((word) => IS_WHOLE_ENDING.test(word));

  if (whole) {
    return whole;
  }

  const hour = words.findIndex((word) => IS_AN_HOUR.test(word));
  const number = words[hour + 1] ?? "";

  if (hour !== -1 && IS_NUMBER.test(number)) {
    return `${shorten(words[hour] ?? "")}${number}`;
  }

  const telling = words.filter((word) => !IS_LOWER_CASE.test(word));
  const [only = "", ...more] = telling.length > 0 ? telling : words;

  if (more.length === 0 && !HAS_DIGIT.test(only)) {
    return `${shorten(only)}${cut(only, LETTERS_OF_ONE_WORD).slice(cut(only, 1).length)}`;
  }

  const parts = [only, ...more].map((word) => shorten(word));
  return keepWhatFits(parts) || cut(parts[0] ?? "", MOST_LETTERS);
}
