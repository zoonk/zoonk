const EMAIL_PATTERN =
  /(?<!\\)[\p{Cased}\u0300-\u036F\p{N}_.+-]+@[\p{Cased}\u0300-\u036F\p{N}_-]+(?:\.[\p{Cased}\u0300-\u036F\p{N}_-]+)+/gu;

const URL_PATTERN = /https?:\/\/[^\s"]+/giu;
const PHONE_PATTERN = /\+?\d[\d\s().-]{7,}\d/gu;
const MIN_PHONE_DIGITS = 9;

const LETTER_WITH_ACCENTS = /[\p{Cased}\p{Script=Arabic}\p{Script=Hebrew}]/gu;
/** Latin, Greek and Cyrillic accents, then the Hebrew and Arabic vowel signs most people leave out. */
const ACCENTS = String.raw`[\u0300-\u036F\u0591-\u05C7\u064B-\u065F\u0670]`;

/** Unicode doesn't split these letters into a plain one and an accent, or doesn't pair their cases. */
const LETTER_SPELLINGS = new Map([
  ["d", "[dđ]"],
  ["đ", "[dđ]"],
  ["i", "[iı]"],
  ["ı", "[iı]"],
  ["l", "[lł]"],
  ["ł", "[lł]"],
  ["o", "[oø]"],
  ["ø", "[oø]"],
  ["ß", "(?:ß|ss)"],
]);

/** The "n" of a line break escaped inside stored JSON ("\nMaria") isn't part of the name after it. */
const WORD_START = String.raw`(?<!(?<!\\)\p{Cased}|${ACCENTS})`;
const WORD_END = String.raw`(?!\p{Cased}|${ACCENTS})`;

const BETWEEN_NAME_PARTS = /[^\p{L}\p{M}\p{Join_Control}]+/u;

/** Part of a full name, but on their own they'd blank every "de" in a Portuguese text. */
const LINKING_WORDS = new Set(
  "al bin da das de del della der di do dos du e el la las le los van von y".split(" "),
);

/** "佐藤はるか" changes script between the family and the given name. */
const SCRIPT_RUNS =
  /\p{Script=Han}+|\p{Script=Hangul}+|\p{Script=Hiragana}+|\p{Script_Extensions=Katakana}+/gu;

/** "田中太郎" and "김민호" hold a family and a given name with nothing to split them at. */
const UNSPLIT_FULL_NAME = /^[\p{Script=Han}\p{Script=Hangul}]{3,}$/u;

function splitAccents(text: string): string {
  return text.normalize("NFC").replaceAll(LETTER_WITH_ACCENTS, (letter) => letter.normalize("NFD"));
}

function dropAccents(text: string): string {
  return splitAccents(text).replaceAll(new RegExp(ACCENTS, "gu"), "");
}

/** Only between other parts: "Van" in "Van Nguyen" and "Le" in "An Le" are names. */
function isLinkingWord({ index, last, part }: { index: number; last: number; part: string }) {
  return index > 0 && index < last && LINKING_WORDS.has(part.toLowerCase());
}

function getNameForms(name: string): string[] {
  const parts = name
    .split(BETWEEN_NAME_PARTS)
    .filter(Boolean)
    .filter((part, index, all) => !isLinkingWord({ index, last: all.length - 1, part }));

  const runs = parts.flatMap((part) => part.match(SCRIPT_RUNS) ?? []);

  const halves = runs.flatMap((run) =>
    UNSPLIT_FULL_NAME.test(run) ? [run.slice(0, 2), run.slice(-2)] : [],
  );

  return [name, ...parts, ...runs, ...halves];
}

/** A single letter is an initial or a widely shared surname, except in Chinese characters ("葵"). */
function isIdentifying(form: string): boolean {
  const characters = form.match(/[\p{L}\p{N}_]/gu) ?? [];
  return characters.length > 1 || /\p{Script=Han}/u.test(form);
}

function toPatternSource(form: string): string {
  return Array.from(form, (character) =>
    /\s/u.test(character)
      ? String.raw`\s*`
      : `${LETTER_SPELLINGS.get(character.toLowerCase()) ?? RegExp.escape(character)}${ACCENTS}*`,
  ).join("");
}

/**
 * Scripts without capitals match anywhere, since many write names against other letters
 * ("田中です", "민호는", "ومحمد").
 */
function toNamePattern(form: string): RegExp {
  const source = toPatternSource(form);
  return new RegExp(/\p{Cased}/u.test(form) ? `${WORD_START}${source}${WORD_END}` : source, "giu");
}

/** A username matches only whole, since its parts are often ordinary words ("enem2026"). */
function toUsernamePattern(username: string): RegExp {
  return new RegExp(
    String.raw`(?<![\p{N}_])${WORD_START}${toPatternSource(username)}${WORD_END}(?![\p{N}_])`,
    "giu",
  );
}

function toPatterns({
  forms,
  toPattern,
}: {
  forms: string[];
  toPattern: (form: string) => RegExp;
}): RegExp[] {
  return [...new Set(forms)]
    .filter((form) => isIdentifying(form))
    .toSorted((left, right) => right.length - left.length)
    .map((form) => toPattern(form));
}

export function getNamePatterns({
  names,
  usernames,
}: {
  names: string[];
  usernames: string[];
}): RegExp[] {
  return [
    ...toPatterns({
      forms: usernames.map((username) => dropAccents(username).trim()),
      toPattern: toUsernamePattern,
    }),
    ...toPatterns({
      forms: names.flatMap((name) => getNameForms(dropAccents(name).trim())),
      toPattern: toNamePattern,
    }),
  ];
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
