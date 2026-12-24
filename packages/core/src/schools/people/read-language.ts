import { toCanonicalLanguage } from "@zoonk/utils/languages";
import { SUPPORTED_LOCALES, isValidLocale } from "@zoonk/utils/locale";
import { normalizeString } from "@zoonk/utils/string";

const LETTERS = "a b c d e f g h i j k l m n o p q r s t u v w x y z".split(" ");
/** Spoken at home by many, with no code of two letters. */
const LONGER_CODES = ["ceb", "fil", "hmn", "ilo", "yue"];
/** What families say, and `Intl` calls something else. */
const ALSO_CALLED = { mandarin: "zh", tagalog: "fil" };

const inEnglish = new Intl.DisplayNames("en", { fallback: "none", type: "language" });

function listCodes(): string[] {
  const short = LETTERS.flatMap((first) => LETTERS.map((second) => first + second));
  return [...short, ...LONGER_CODES].filter((code) => inEnglish.of(code) !== undefined);
}

/** Every language by the name each of our own gives it, and by the one it gives itself. */
function nameLanguages(): Map<string, string> {
  const codes = listCodes();
  const known = new Map<string, string>(Object.entries(ALSO_CALLED));

  const add = (reader: string, code: string) => {
    const names = new Intl.DisplayNames(reader, { fallback: "none", type: "language" });
    const name = normalizeString(names.of(code) ?? "");

    if (name && !known.has(name)) {
      known.set(name, toCanonicalLanguage(code));
    }
  };

  for (const reader of SUPPORTED_LOCALES) {
    codes.forEach((code) => add(reader, code));
  }

  codes.forEach((code) => add(code, code));
  return known;
}

const CODE = /^(?:[a-z]{2}(?:-[a-z]{2})?|[a-z]{3})$/iu;

/**
 * "PT", "pt-BR" and "SPA". Two letters only for the app's own, since "No" and "Si" are answers in a list more
 * often than Norwegian and Sinhala, and three only when they're the long way to write two.
 */
function readCode(text: string): string | null {
  if (!CODE.test(text) || inEnglish.of(text) === undefined) {
    return null;
  }

  const code = toCanonicalLanguage(text);
  const isShort = text.length !== 3;
  return (isShort ? isValidLocale(code) : code.length === 2) ? code : null;
}

let byName: Map<string, string> | null = null;

/**
 * "Português", "portuguese" and "PT" as the one we can write in. Null for what names none or several, such as
 * "Spanish and English": it stays as the school wrote it, and nobody is written to in a guess.
 */
export function readLanguage(said: string): string | null {
  byName ??= nameLanguages();
  const text = said.trim();
  return byName.get(normalizeString(text)) ?? readCode(text);
}

/** The first of what someone speaks that we can write in. */
export function findLanguage(said: readonly string[]): string | null {
  return said.map((text) => readLanguage(text)).find((language) => language !== null) ?? null;
}
