import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { z } from "zod";
import words from "./family-words.json";

/**
 * What a school's own rules say to a family, in the languages families read, which are more than the app's.
 * They're written ahead, so "where is Ana?" never waits for a model, costs nothing and never says something
 * else. None says a child's gender, and none accuses.
 */
const familyWordsSchema = z.object({
  /** Above a message about one child, or a few. */
  about: z.string().includes("{child}"),
  /** The button to everything else a family has, past the code. */
  allChildren: z.string(),
  answer: z.string(),
  arrived: z.string().includes("{child}"),
  /** The same, read after its day. */
  arrivedOn: z.string().includes("{child}").includes("{day}"),
  away: z.string().includes("{child}"),
  /** They heard the child is at school, and that was wrong. */
  awayAgain: z.string().includes("{child}"),
  awayOn: z.string().includes("{child}").includes("{day}"),
  /** Only once somebody at school said they are. */
  calling: z.string(),
  code: z.string(),
  codeEnds: z.string(),
  later: z.string(),
  /** A class had the child that day, and a later one doesn't. */
  left: z.string().includes("{child}"),
  meeting: z.string().includes("{child}").includes("{teacher}"),
  /** To the phones someone already had, when they add one. */
  newContact: z.string().includes("{address}"),
  no: z.string(),
  open: z.string(),
  report: z.string().includes("{child}"),
  /** The button for one more page of what they sent. */
  sendAnother: z.string(),
  /** The button for a doctor's note, once they said their child is sick. */
  sendNote: z.string(),
  /** The button for what the school asked them to send back. */
  sendPaper: z.string(),
  /** Over an answer somebody at school has to read first. */
  sent: z.string(),
  sick: z.string(),
  signed: z.string(),
  /** In place of any other name, where a voice of ours reads it. */
  someone: z.string(),
  stop: z.string(),
  thanks: z.string(),
  unknown: z.string(),
  /** They didn't know, so the school does now, and nobody there said they're calling yet. */
  waitForCall: z.string(),
  what: z.string(),
  /** Back to a phone whose answer could be to more than one message, above a link to each. */
  which: z.string(),
  write: z.string(),
  /** How the year ended is there to read, which never says how. */
  year: z.string().includes("{child}"),
  /** The same once it was put right. */
  yearAgain: z.string().includes("{child}"),
  yes: z.string(),
  /** In place of their child's name, where a voice of ours reads it: no name leaves the school. */
  yourChild: z.string(),
});
export type FamilyWords = z.output<typeof familyWordsSchema>;

const FAMILY_WORDS = z.record(z.string(), familyWordsSchema).parse(words);

export const FAMILY_LANGUAGES = Object.keys(FAMILY_WORDS);

const toBase = (language: string) => language.split("-", 1)[0]?.toLowerCase() ?? "";

/** The first of these languages we have words in, English when there's none. */
export function pickFamilyLanguage(languages: readonly (string | null | undefined)[]): string {
  return (
    languages.map((language) => toBase(language ?? "")).find((base) => base in FAMILY_WORDS) ??
    DEFAULT_LOCALE
  );
}

export function getFamilyWords(language: string): FamilyWords {
  const found = FAMILY_WORDS[pickFamilyLanguage([language])];

  if (!found) {
    throw new Error("English is missing from the words families read");
  }

  return found;
}

/** "Ana and Bento", as that language joins names. */
export function joinNames(names: readonly string[], language: string): string {
  return new Intl.ListFormat(language, { type: "conjunction" }).format(names);
}

export function fillWords(text: string, values: Partial<Record<string, string>>): string {
  return text.replaceAll(/\{(?<name>\w+)\}/gu, (whole, name: string) => values[name] ?? whole);
}
