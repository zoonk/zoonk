import { normalizeString } from "@zoonk/utils/string";
import {
  HEADING_WORDS,
  type HeadingMeaning,
  type HeadingPerson,
  LONGEST_HEADING,
  isHeadingPerson,
} from "./heading-words";

/** What one column holds. `nth` tells "Guardian 1" from "Guardian 2". */
export type ListColumn = {
  /** The heading itself names the person, as "Student email" does and "Email" doesn't. */
  isNamed?: boolean;
  nth: number;
  of: HeadingPerson;
  what: HeadingMeaning;
};

const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
/** The later ones only say what the first one is of: "class name", "phone number". */
const WEAKER: HeadingMeaning[] = ["name", "officialNumber", "rollNumber"];

const NTH = /^(?<nth>[1-9])[ºª]?$/u;

type Found = ReturnType<typeof HEADING_WORDS.get>;

/** Longer than any heading, so it's a note somebody wrote. */
const LONGEST_TEXT = 100;
const LONGEST_JOINED = 8;

function countDown(from: number): number[] {
  return Array.from({ length: from }, (_, index) => from - index);
}

const LENGTHS = countDown(LONGEST_HEADING);
const LETTERS = countDown(LONGEST_JOINED);

function readSpacedWords(words: string[]): Found[] {
  const found: Found[] = [];
  let at = 0;

  while (at < words.length) {
    const start = at;

    const length = LENGTHS.find(
      (count) =>
        start + count <= words.length &&
        HEADING_WORDS.has(words.slice(start, start + count).join(" ")),
    );

    found.push(length ? HEADING_WORDS.get(words.slice(at, at + length).join(" ")) : undefined);
    at += length ?? 1;
  }

  return found;
}

/** Japanese and Korean headings put no space between their words. */
function readJoinedWords(text: string): Found[] {
  const found: Found[] = [];
  let at = 0;

  while (at < text.length) {
    const start = at;
    const length = LETTERS.find((count) => HEADING_WORDS.has(text.slice(start, start + count)));
    found.push(length ? HEADING_WORDS.get(text.slice(at, at + length)) : undefined);
    at += length ?? 1;
  }

  return found;
}

function toWords(heading: string): string[] {
  return normalizeString(heading)
    .replaceAll("ı", "i")
    .replaceAll("#", " no ")
    .split(/[^\p{L}\p{M}\p{N}º]+/u)
    .filter(Boolean);
}

function readWhat(things: HeadingMeaning[]): HeadingMeaning | null {
  const strong = new Set(things.filter((thing) => !WEAKER.includes(thing)));

  if (strong.size === 0) {
    return WEAKER.find((thing) => things.includes(thing)) ?? "name";
  }

  if (strong.has("class") && [...strong].every((thing) => thing === "class" || thing === "grade")) {
    return "class";
  }

  const [only = null] = strong;
  return strong.size === 1 ? only : null;
}

function readWhose(people: HeadingPerson[]): HeadingPerson | null {
  const named = new Set(people.filter((person) => person !== "person" && person !== "guardian"));
  const [only = people.includes("guardian") ? "guardian" : "person"] = named;
  return named.size > 1 ? null : only;
}

/** Null when any word of it is one we don't know: "School name" isn't the student's name. */
export function readHeading(heading: string): ListColumn | null {
  if (heading.length > LONGEST_TEXT) {
    return null;
  }

  const words = toWords(heading);
  const number = words.map((word) => NTH.exec(word)?.groups?.nth).find(Boolean);
  const named = words.filter((word) => !NTH.test(word));

  const found = named.some((word) => NO_SPACES.test(word))
    ? named.flatMap((word) => readJoinedWords(word))
    : readSpacedWords(named);

  const said = found.filter((meaning) => meaning !== undefined && meaning !== "filler");

  if (said.length === 0 || found.includes(undefined)) {
    return null;
  }

  const of = readWhose(said.filter((meaning) => isHeadingPerson(meaning)));

  const isNamed = said.includes("person") || said.includes("ownEmail");

  const what = readWhat(
    said
      .map((meaning) => (meaning === "ownEmail" ? "email" : meaning))
      .filter((meaning): meaning is HeadingMeaning => !isHeadingPerson(meaning)),
  );

  return of && what && { nth: Number(number ?? 1), of, what, ...(isNamed && { isNamed }) };
}
