export type ReadingScript = "Cyrl" | "Latn";

const SERBIAN_LATIN = new Map([
  ["а", "a"],
  ["б", "b"],
  ["в", "v"],
  ["г", "g"],
  ["д", "d"],
  ["ђ", "đ"],
  ["е", "e"],
  ["ж", "ž"],
  ["з", "z"],
  ["и", "i"],
  ["ј", "j"],
  ["к", "k"],
  ["л", "l"],
  ["љ", "lj"],
  ["м", "m"],
  ["н", "n"],
  ["њ", "nj"],
  ["о", "o"],
  ["п", "p"],
  ["р", "r"],
  ["с", "s"],
  ["т", "t"],
  ["ћ", "ć"],
  ["у", "u"],
  ["ф", "f"],
  ["х", "h"],
  ["ц", "c"],
  ["ч", "č"],
  ["џ", "dž"],
  ["ш", "š"],
]);

const UPPERCASE_LETTER = /\p{Lu}/u;

function isUppercase(char: string | undefined): boolean {
  return char !== undefined && UPPERCASE_LETTER.test(char);
}

/** "Љубљана" is "Ljubljana", and "ЉУБЉАНА" is "LJUBLJANA". */
function toLatinLetter(text: string, index: number): string {
  const char = text[index] ?? "";
  const lower = char.toLowerCase();
  const latin = SERBIAN_LATIN.get(lower);

  if (latin === undefined) {
    return char;
  }

  if (char === lower) {
    return latin;
  }

  const shoutedWord = isUppercase(text[index + 1]) || isUppercase(text[index - 1]);
  return shoutedWord ? latin.toUpperCase() : latin.charAt(0).toUpperCase() + latin.slice(1);
}

export function toSerbianLatin(text: string): string {
  return text.replaceAll(/\p{Script=Cyrillic}/gu, (_char, index: number) =>
    toLatinLetter(text, index),
  );
}

/**
 * Languages written in two scripts that convert one way letter for letter. Their shared content is
 * stored in `stored`, and a learner can read it in `other`. Serbian goes Cyrillic to Latin without
 * exceptions; the other way is ambiguous ("injekcija" is инјекција, not ињекција).
 */
const CONVERTIBLE_SCRIPTS: Record<
  string,
  { convert: (text: string) => string; other: ReadingScript; stored: ReadingScript }
> = { sr: { convert: toSerbianLatin, other: "Latn", stored: "Cyrl" } };

function getBase(language: string): string {
  return language.toLowerCase().split(/[-_]/u)[0] ?? "";
}

export function getStoredScript(language: string): ReadingScript | null {
  return CONVERTIBLE_SCRIPTS[getBase(language)]?.stored ?? null;
}

/** The scripts a learner can read the language in, the stored one first; empty for one script. */
export function getReadingScripts(language: string): ReadingScript[] {
  const scripts = CONVERTIBLE_SCRIPTS[getBase(language)];
  return scripts ? [scripts.stored, scripts.other] : [];
}

export function isReadingScriptOf(language: string, script: string): script is ReadingScript {
  return getReadingScripts(language).some((candidate) => candidate === script);
}

/** Text stored in the language's script, as a reader of `script` reads it. */
export function inReadingScript({
  language,
  script,
  text,
}: {
  language: string;
  script: ReadingScript | null;
  text: string;
}): string {
  const scripts = CONVERTIBLE_SCRIPTS[getBase(language)];

  if (!scripts || !script || script === scripts.stored) {
    return text;
  }

  return scripts.convert(text);
}
