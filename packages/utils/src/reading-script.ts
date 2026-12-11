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

const SCHEME = /[a-z][a-z\d+.-]*$/iu;
const WORD_GAP = /\s/u;
const CYRILLIC = /\p{Script=Cyrillic}/u;
/** How far back a range looks for where its word starts; no link's address is longer. */
const MAX_ADDRESS_LENGTH = 2048;

/** Whether the letters read so far are in a link's address, which names a page and never converts. */
type LinkState = { address: boolean; destination: boolean; wordStart: number };

/**
 * The state after `text[index]`: an address starts after a scheme (`https://`) or `www.` and lasts
 * to the end of its word, and a Markdown link's destination runs from `](` to `)`. Its text converts.
 */
function readLinkChar(text: string, index: number, state: LinkState): LinkState {
  const char = text[index] ?? "";

  if (WORD_GAP.test(char)) {
    return { address: false, destination: false, wordStart: index + 1 };
  }

  const startsAddress =
    (char === "/" &&
      text.startsWith("://", index - 2) &&
      SCHEME.test(text.slice(state.wordStart, index - 2))) ||
    (char === "." && text.slice(index - 3, index + 1).toLowerCase() === "www.");

  return {
    address: state.address || startsAddress,
    destination:
      char === ")" ? false : state.destination || (char === "(" && text[index - 1] === "]"),
    wordStart: state.wordStart,
  };
}

function findWordStart(text: string, index: number): number {
  const limit = Math.max(0, index - MAX_ADDRESS_LENGTH);
  let start = index;

  while (start > limit && !WORD_GAP.test(text[start - 1] ?? "")) {
    start -= 1;
  }

  return start;
}

/** The link state at `start`, read from where its word starts. */
function readLinkStateAt(text: string, start: number): LinkState {
  let state: LinkState = {
    address: false,
    destination: false,
    wordStart: findWordStart(text, start),
  };

  for (let index = state.wordStart; index < start; index += 1) {
    state = readLinkChar(text, index, state);
  }

  return state;
}

/**
 * `text` from `start` to `end` in Latin, each letter cased by the ones around it in `text`. A
 * stream passes the state the last piece ended in, so no letter is read twice.
 */
function toSerbianLatinBetween(
  text: string,
  start: number,
  end: number,
  from: LinkState = readLinkStateAt(text, start),
): { latin: string; state: LinkState } {
  let state = from;
  let latin = "";

  for (let index = start; index < end; index += 1) {
    const char = text[index] ?? "";
    const kept = state.address || state.destination || !CYRILLIC.test(char);
    latin += kept ? char : toLatinLetter(text, index);
    state = readLinkChar(text, index, state);
  }

  return { latin, state };
}

export function toSerbianLatin(text: string): string {
  return toSerbianLatinBetween(text, 0, text.length).latin;
}

/**
 * Languages written in two scripts that convert one way letter for letter. Their shared content is
 * stored in `stored`, and a learner can read it in `other`. Serbian goes Cyrillic to Latin without
 * exceptions; the other way is ambiguous ("injekcija" is инјекција, not ињекција).
 */
const CONVERTIBLE_SCRIPTS: Record<
  string,
  { convert: typeof toSerbianLatinBetween; other: ReadingScript; stored: ReadingScript }
> = { sr: { convert: toSerbianLatinBetween, other: "Latn", stored: "Cyrl" } };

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

  return scripts.convert(text, 0, text.length).latin;
}

const ENDS_WITH_CYRILLIC = /\p{Script=Cyrillic}$/u;

/**
 * `inReadingScript` for text that arrives in pieces, such as a streamed reply. A letter waits for
 * the next one, since a capital digraph is written by the letter after it: "Љу" is "Lju", "ЉУ" is
 * "LJU". Each letter converts once, as it settles. `end` sends what's left once the text is complete.
 */
export function createReadingScriptReplacer({
  language,
  script,
}: {
  language: string;
  script: ReadingScript | null;
}): { end: () => string; push: (piece: string) => string } {
  const scripts = CONVERTIBLE_SCRIPTS[getBase(language)];

  if (!scripts || !script || script === scripts.stored) {
    return { end: () => "", push: (piece) => piece };
  }

  const { convert } = scripts;
  let text = "";
  let sent = 0;
  let state: LinkState | undefined;

  const send = (settled: number) => {
    const converted = convert(text, sent, settled, state);
    sent = settled;
    state = converted.state;
    return converted.latin;
  };

  return {
    end: () => send(text.length),
    push: (piece) => {
      text += piece;
      return send(ENDS_WITH_CYRILLIC.test(text) ? text.length - 1 : text.length);
    },
  };
}

export type ScriptChoice = {
  code: ReadingScript;
  /** In the learner's language, as CLDR names it. */
  name: string;
  /** "Hello" in the language, written in this script. */
  sample: string;
};

const SAMPLES: Record<string, string> = { sr: "Здраво" };

function capitalize(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** The scripts a learner can read the language in, the stored one first; empty for one script. */
export function getScriptChoices({
  language,
  userLanguage,
}: {
  language: string;
  userLanguage: string;
}): ScriptChoice[] {
  const names = new Intl.DisplayNames([userLanguage], { type: "script" });
  const sample = SAMPLES[getBase(language)] ?? "";

  return getReadingScripts(language).map((code) => ({
    code,
    name: capitalize(names.of(code) ?? code),
    sample: inReadingScript({ language, script: code, text: sample }),
  }));
}

export const SCRIPT_NAMES: Record<ReadingScript, string> = { Cyrl: "Cyrillic", Latn: "Latin" };

export function isReadingScript(value: string): value is ReadingScript {
  return Object.hasOwn(SCRIPT_NAMES, value);
}

const SCRIPT_LETTER: Record<ReadingScript, RegExp> = {
  Cyrl: /\p{Script=Cyrillic}/u,
  Latn: /\p{Script=Latin}/u,
};

export function getOtherScript(language: string): ReadingScript | null {
  return CONVERTIBLE_SCRIPTS[getBase(language)]?.other ?? null;
}

const TRAILING_PUNCTUATION = /[.,;:!?)"'»”’]+$/u;
const EMAIL = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/iu;
const LINK = /^(?:https?:\/\/|www\.)\S+$|^[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}(?:\/\S*)?$/u;
const LOWERCASE_LETTER = /\p{Ll}/u;

/** An email, a link or an acronym in capitals (SMS, USB-C) is written as it is in any script. */
function isWrittenAsIs(token: string): boolean {
  const bare = token.replace(TRAILING_PUNCTUATION, "");
  return EMAIL.test(bare) || LINK.test(bare) || !LOWERCASE_LETTER.test(bare);
}

/**
 * The words of `text` written in its language's other script, such as Latin "čaj" in Serbian, which
 * is stored in Cyrillic. Empty for a language written in one script.
 */
export function listOtherScriptWords({
  language,
  text,
}: {
  language: string;
  text: string;
}): string[] {
  const other = getOtherScript(language);

  if (!other) {
    return [];
  }

  return text
    .split(/\s+/u)
    .filter((token) => SCRIPT_LETTER[other].test(token) && !isWrittenAsIs(token));
}

function toWordKey(word: string): string {
  return word.replaceAll(/^[^\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, "").toLowerCase();
}

/**
 * Two different words that read the same in the language's other script, so a reader of that script
 * can't tell them apart: Serbian инјекција and ињекција are both "injekcija". The same word twice
 * (је … је) is one word. Null when no two collide or the language has one script.
 */
export function findOtherScriptTwins({
  language,
  words,
}: {
  language: string;
  words: readonly string[];
}): [string, string] | null {
  const other = getOtherScript(language);

  if (!other) {
    return null;
  }

  const distinct = [...new Map(words.map((word) => [toWordKey(word), word])).entries()].filter(
    ([key]) => key,
  );

  const read = (key: string) => inReadingScript({ language, script: other, text: key });

  const pairs = distinct.flatMap(([key, word], index) => {
    const twin = distinct.slice(index + 1).find(([otherKey]) => read(otherKey) === read(key));
    return twin ? [[word, twin[1]] as [string, string]] : [];
  });

  return pairs[0] ?? null;
}
