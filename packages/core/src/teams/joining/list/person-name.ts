import { NO_SPACE_SCRIPT } from "@zoonk/utils/string";
import { normalizeHeader } from "./column-words";
import { isAlmostWord } from "./near-teams";

const HANGUL = /\p{Script=Hangul}/u;
/** 김민수 is a family's name and a person's own. 佐々木 can be a family's alone. */
const WHOLE_KOREAN = 3;
const WHOLE_JAPANESE = 4;

/** Whether its script writes words together, or a name with a space or without one: 山田 太郎 is 山田太郎. */
export function isUnspaced(text: string): boolean {
  return NO_SPACE_SCRIPT.test(text) || HANGUL.test(text);
}

/** One person's name, however each list writes it. */
export function normalizeName(name: string): string {
  const words = normalizeHeader(name);
  return isUnspaced(words) ? words.replaceAll(" ", "") : words;
}

/** The same for "Tomás Ortega" and "ortega tomas", which is one person or two. */
export function toAnyOrder(name: string): string {
  return normalizeName(name).split(" ").toSorted().join(" ");
}

/** With one name alone, two people can share it. */
export function isWholeName(name: string): boolean {
  const words = normalizeHeader(name);

  return (
    words.includes(" ") ||
    (isUnspaced(words) && words.length >= (HANGUL.test(words) ? WHOLE_KOREAN : WHOLE_JAPANESE))
  );
}

/** Tom Beker and Tom Becker: one first name, and a slip in the rest. */
export function isAlmostName(a: string, b: string): boolean {
  const [[first, ...rest], [other, ...more]] = [
    normalizeName(a).split(" "),
    normalizeName(b).split(" "),
  ];

  return (
    first === other &&
    rest.length > 0 &&
    rest.length === more.length &&
    rest.every((word, index) => isAlmostWord(word, more[index] ?? ""))
  );
}
