import { removeAccents } from "@zoonk/utils/string";

const EMAIL_PATTERN =
  /[\p{Cased}\u0300-\u036F\p{N}_.+-]+@[\p{Cased}\u0300-\u036F\p{N}_-]+(?:\.[\p{Cased}\u0300-\u036F\p{N}_-]+)+/gu;

const URL_PATTERN = /https?:\/\/\S+/giu;
const PHONE_PATTERN = /\+?\d[\d\s().-]{7,}\d/gu;
const MIN_PHONE_DIGITS = 9;

const ANY_ACCENTS = String.raw`[\u0300-\u036F]*`;
/** The "n" of a line break escaped inside stored JSON ("\nMaria") isn't part of the name after it. */
const WORD_START = String.raw`(?<!(?<!\\)\p{Cased}|[\u0300-\u036F])`;
const WORD_END = String.raw`(?![\p{Cased}\u0300-\u036F])`;

const BETWEEN_NAME_PARTS = /[^\p{L}\p{M}\p{Join_Control}]+/u;
const MIN_NAME_LENGTH = 2;
const MIN_LENGTH_IN_ANY_CASE = 3;

/** "田中太郎" and "김민호" hold a family and a given name with no space to split them at. */
const UNSPACED_FULL_NAME = /^[\p{Script=Han}\p{Script=Hangul}]{3,}$/u;

function splitAccents(text: string): string {
  return text.normalize("NFC").replaceAll(/\p{Cased}/gu, (letter) => letter.normalize("NFD"));
}

function getNameForms(name: string): string[] {
  const parts = name.split(BETWEEN_NAME_PARTS);

  const unspacedParts = parts.flatMap((part) =>
    UNSPACED_FULL_NAME.test(part) ? [part.slice(0, 2), part.slice(-2)] : [],
  );

  return [name, ...parts, ...unspacedParts];
}

function countNameCharacters(text: string): number {
  return text.match(/[\p{L}\p{N}_]/gu)?.length ?? 0;
}

function toPatternSource(characters: string[]): string {
  return characters
    .map((character) =>
      /\s/u.test(character) ? String.raw`\s*` : `${RegExp.escape(character)}${ANY_ACCENTS}`,
    )
    .join("");
}

/**
 * Scripts without capitals match anywhere, since many write names against other letters
 * ("田中です", "민호는", "ومحمد"). Two letters in the others are often a word ("an", "le"), so they
 * match only when capitalized.
 */
function toNamePattern(name: string): RegExp {
  const [first = "", ...rest] = name;

  if (!/\p{Cased}/u.test(name)) {
    return new RegExp(toPatternSource([first, ...rest]), "gu");
  }

  const source =
    countNameCharacters(name) < MIN_LENGTH_IN_ANY_CASE
      ? `${toPatternSource([first.toUpperCase()])}(?i:${toPatternSource(rest)})`
      : `(?i:${toPatternSource([first, ...rest])})`;

  return new RegExp(`${WORD_START}${source}${WORD_END}`, "gu");
}

/** A username matches only whole, since its parts are often ordinary words ("enem2026"). */
export function getNamePatterns({
  names,
  usernames,
}: {
  names: string[];
  usernames: string[];
}): RegExp[] {
  const forms = [
    ...names.flatMap((name) => getNameForms(removeAccents(name).trim())),
    ...usernames.map((username) => removeAccents(username).trim()),
  ];

  return [...new Set(forms)]
    .filter((form) => countNameCharacters(form) >= MIN_NAME_LENGTH)
    .toSorted((left, right) => right.length - left.length)
    .map((form) => toNamePattern(form));
}

export function anonymize({
  namePatterns,
  text,
}: {
  namePatterns: RegExp[];
  text: string;
}): string {
  const withoutContacts = splitAccents(text)
    .replaceAll(EMAIL_PATTERN, "[email]")
    .replaceAll(URL_PATTERN, "[link]")
    .replaceAll(PHONE_PATTERN, (match) =>
      match.replaceAll(/\D/gu, "").length >= MIN_PHONE_DIGITS ? "[phone]" : match,
    );

  return namePatterns
    .reduce((result, pattern) => result.replaceAll(pattern, "[name]"), withoutContacts)
    .normalize("NFC");
}
