import { normalizeString } from "@zoonk/utils/string";
import {
  HEADING_WORDS,
  type HeadingMeaning,
  type HeadingPerson,
  LONGEST_HEADING,
  isHeadingPerson,
} from "./heading-words";

/** What one column holds. `nth` tells "Guardian 1" from "Guardian 2". */
export type ListColumn = { nth: number; of: HeadingPerson; what: HeadingMeaning };

const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
/** The later ones only say what the first one is of: "class name", "phone number". */
const WEAKER: HeadingMeaning[] = ["name", "officialNumber", "rollNumber"];

const NTH = /^(?<nth>[1-9])[ºª]?$/u;

type Found = ReturnType<typeof HEADING_WORDS.get>;

function readSpacedWords(words: string[]): Found[] {
  const [first] = words;

  if (first === undefined) {
    return [];
  }

  const length = Array.from(
    { length: LONGEST_HEADING },
    (_, index) => LONGEST_HEADING - index,
  ).find((count) => count <= words.length && HEADING_WORDS.has(words.slice(0, count).join(" ")));

  return [
    length ? HEADING_WORDS.get(words.slice(0, length).join(" ")) : undefined,
    ...readSpacedWords(words.slice(length ?? 1)),
  ];
}

function readJoinedWords(text: string): Found[] {
  if (!text) {
    return [];
  }

  const length = Array.from({ length: text.length }, (_, index) => text.length - index).find(
    (count) => HEADING_WORDS.has(text.slice(0, count)),
  );

  return [
    length ? HEADING_WORDS.get(text.slice(0, length)) : undefined,
    ...readJoinedWords(text.slice(length ?? 1)),
  ];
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

  const what = readWhat(
    said.filter((meaning): meaning is HeadingMeaning => !isHeadingPerson(meaning)),
  );

  return of && what && { nth: Number(number ?? 1), of, what };
}
