import { normalizeString } from "@zoonk/utils/string";

export type PersonName = {
  calledName: string | null;
  familyName: string | null;
  givenName: string;
};

/** They stay small, and go with the name after them. */
const PARTICLES = new Set(
  "da das de del della den der di do dos du e el la las le los ten ter van von y zu".split(" "),
);

const FAMILY_FIRST = new Set(["ja", "ko", "zh", "hu"]);
/** Where a person carries both parents' family names. */
const TWO_FAMILY_NAMES = new Set(["es"]);
const PREFIX = /^(?<prefix>mc|o['’]|d['’])(?<rest>\p{L}.*)$/iu;
const SUFFIX = /^(?:jr|sr|ii|iii|iv|filho|junior|neto|sobrinho)\.?$/iu;

/** "3." or a bullet in front of a name. */
export const LINE_MARK = /^\s*(?:\d+\s*[-.)ºª]*|[-•*])\s*(?=\p{L})/u;

function isParticle(word: string): boolean {
  return PARTICLES.has(normalizeString(word));
}

function capitalize(word: string, language: string): string {
  const prefixed = PREFIX.exec(word)?.groups;

  if (prefixed?.prefix && prefixed.rest) {
    return capitalize(prefixed.prefix, language) + capitalize(prefixed.rest, language);
  }

  const [first = "", ...rest] = word;
  return first.toLocaleUpperCase(language) + rest.join("").toLocaleLowerCase(language);
}

/** "MARIA DOS SANTOS" and "maria dos santos" become "Maria dos Santos"; "Ana McKay" stays. */
function fixCase({
  isFamily = false,
  language,
  name,
}: {
  isFamily?: boolean;
  language: string;
  name: string;
}): string {
  const isShouted = name === name.toLocaleUpperCase(language);
  const isQuiet = name === name.toLocaleLowerCase(language);

  if (!(isShouted || isQuiet) || !/\p{Lu}|\p{Ll}/u.test(name)) {
    return name;
  }

  return name
    .split(" ")
    .map((word, index, words) =>
      isParticle(word) && index < words.length - 1 && (isFamily || index > 0)
        ? word.toLocaleLowerCase(language)
        : word
            .split("-")
            .map((part) => capitalize(part, language))
            .join("-"),
    )
    .join(" ");
}

/** How many words from the end are one family name, with the particles before it. */
function countFamilyWords(words: string[], names: number): number {
  const last = SUFFIX.test(words.at(-1) ?? "") ? 2 : 1;
  const starts = words.length - last;
  let start = starts;

  for (let left = names; left > 0; left -= 1) {
    start = left === names ? starts : start - 1;

    while (start > 1 && isParticle(words[start - 1] ?? "")) {
      start -= 1;
    }
  }

  return words.length - Math.max(1, start);
}

function countLeadingFamilyWords(words: string[], names: number): number {
  let end = 0;

  for (let left = names; left > 0; left -= 1) {
    while (end < words.length - 2 && isParticle(words[end] ?? "")) {
      end += 1;
    }

    end += 1;
  }

  return Math.min(end, words.length - 1);
}

function splitWords({
  familyFirst,
  firstNames,
  language,
  words,
}: {
  familyFirst: boolean;
  firstNames: ReadonlySet<string>;
  language: string;
  words: string[];
}): [given: string[], family: string[]] {
  if (words.length < 2) {
    return [words, []];
  }

  const names = TWO_FAMILY_NAMES.has(language) && words.length > 2 ? 2 : 1;

  if (familyFirst) {
    const family = countLeadingFamilyWords(words, names);
    return [words.slice(family), words.slice(0, family)];
  }

  if (names === 2) {
    const family = countFamilyWords(words, names);
    return [words.slice(0, -family), words.slice(-family)];
  }

  const more = words
    .slice(1, -1)
    .findIndex((word) => isParticle(word) || !firstNames.has(normalizeString(word)));

  const given = 1 + (more === -1 ? words.length - 2 : more);
  return [words.slice(0, given), words.slice(given)];
}

function toWords(text: string): string[] {
  return text.split(/\s+/u).filter(Boolean);
}

/** The first word of a name written given name first, for `readPersonName` to know "Maria Eduarda" by. */
export function findFirstName(name: string): string | null {
  const [, afterComma] = name.split(",");
  const [first] = toWords(afterComma ?? name);
  return first ? normalizeString(first) : null;
}

/**
 * "SILVA, Ana B.", "Ana Silva", "LÓPEZ RAMÍREZ ANA MARÍA" under a heading that puts the family first.
 * Where one part ends is a guess when nothing marks it, and the whole name always reads the same.
 */
export function readPersonName({
  familyFirst = false,
  firstNames = new Set(),
  language,
  text,
}: {
  familyFirst?: boolean;
  firstNames?: ReadonlySet<string>;
  language: string;
  text: string;
}): PersonName | null {
  const called = /\((?<called>\p{L}[^()]*)\)|["“](?<quoted>\p{L}[^"”]*)["”]/u.exec(text);
  const calledName = called?.groups?.called ?? called?.groups?.quoted ?? null;

  const plain = text
    .replace(called?.[0] ?? "", " ")
    .replace(LINE_MARK, "")
    .replaceAll(/\s+/gu, " ")
    .replace(/[\s,;.]+$/u, (end) => (end.startsWith(".") ? "." : ""))
    .trim();

  if (!/\p{L}/u.test(plain)) {
    return null;
  }

  const parts = plain.split(/\s*,\s*/u);

  const [given, family] =
    parts.length === 2 && !SUFFIX.test(parts[1] ?? "")
      ? [toWords(parts[1] ?? ""), toWords(parts[0] ?? "")]
      : splitWords({
          familyFirst: familyFirst || FAMILY_FIRST.has(language),
          firstNames,
          language,
          words: toWords(plain.replaceAll(",", " ")),
        });

  return {
    calledName: calledName && fixCase({ language, name: calledName.trim() }),
    familyName:
      family.length > 0 ? fixCase({ isFamily: true, language, name: family.join(" ") }) : null,
    givenName: fixCase({ language, name: given.join(" ") }),
  };
}
