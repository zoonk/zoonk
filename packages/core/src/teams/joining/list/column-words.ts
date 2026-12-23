import { removeAccents } from "@zoonk/utils/string";
import { WHO_WORDS } from "./who-words";
import { WORK_WORDS } from "./work-words";

/** What a column of a list of people can hold. */
export const COLUMNS = [
  "email",
  "familyName",
  "firstDay",
  "givenName",
  "language",
  "lead",
  "name",
  "number",
  "place",
  "team",
] as const;

export type Column = (typeof COLUMNS)[number];

const WORDS: Record<Column, readonly string[]> = { ...WHO_WORDS, ...WORK_WORDS };

/** A header as it's compared: no accents, marks or doubled spaces, in lowercase. */
export function normalizeHeader(text: string): string {
  return removeAccents(text.normalize("NFKC"))
    .toLowerCase()
    .replaceAll("ł", "l")
    .replaceAll("ı", "i")
    .replaceAll(/[^\p{L}\p{N}+]+/gu, " ")
    .trim();
}

const BY_WORD: ReadonlyMap<string, Column> = new Map(
  COLUMNS.flatMap((column) =>
    WORDS[column].map((word): [string, Column] => [normalizeHeader(word), column]),
  ),
);

/** What a column holds by its header, which may say it in two languages ("Name / Nombre"). */
export function readHeader(text: string): Column | null {
  const whole = BY_WORD.get(normalizeHeader(text));

  if (whole) {
    return whole;
  }

  const parts = text.split(/[/|()\n]| - /u).map((part) => BY_WORD.get(normalizeHeader(part)));
  return parts.find((column) => column !== undefined) ?? null;
}
