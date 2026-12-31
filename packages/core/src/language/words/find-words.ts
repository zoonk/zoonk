import { getBaseLanguage } from "@zoonk/utils/languages";
import { inReadingScript } from "@zoonk/utils/reading-script";
import { NO_SPACE_SCRIPT, segmentWords } from "@zoonk/utils/string";

/** By language, since "die" is an article in German and a verb in English. */
const ARTICLES: Readonly<Record<string, ReadonlySet<string>>> = {
  de: new Set(["der", "die", "das", "den", "dem", "des", "ein", "eine", "einen", "einem", "einer"]),
  en: new Set(["a", "an", "the"]),
  es: new Set(["el", "la", "los", "las", "un", "una", "unos", "unas"]),
  fr: new Set(["le", "la", "les", "l", "un", "une", "du", "des"]),
  it: new Set(["il", "lo", "la", "i", "gli", "le", "l", "un", "uno", "una"]),
  nl: new Set(["de", "het", "een"]),
  pt: new Set(["o", "a", "os", "as", "um", "uma", "uns", "umas"]),
};

/** Shorter words after an article's spelling are rarely nouns: "o que", "het is", "lo so". */
const MIN_NOUN_LENGTH = 3;
const NOT_NOUNS = new Set(["que"]);
const CAPITAL = /^\p{Lu}/u;

function listTokens(text: string): string[] {
  return text.normalize("NFC").match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
}

/**
 * A line's words in a row, with a space at each end so a match starts and ends on whole words. A
 * language written in two scripts is keyed in Latin, since a learner types it in either one.
 */
export function toLineKey({ language, text }: { language: string; text: string }): string {
  const words = inReadingScript({ language, script: "Latn", text }).toLocaleLowerCase(language);
  return ` ${listTokens(words).join(" ")} `;
}

/**
 * A noun is taught with its article, and a line may use another or none: "il caffè" is in "Vorrei
 * un caffè". German writes its nouns with a capital, so "das" stays in "das ist".
 */
function withoutArticle({ language, text }: { language: string; text: string }): string {
  const base = getBaseLanguage(language);
  const [article = "", noun = "", ...rest] = listTokens(text);

  const isNoun =
    noun.length >= MIN_NOUN_LENGTH &&
    !NOT_NOUNS.has(noun.toLowerCase()) &&
    (base !== "de" || CAPITAL.test(noun));

  return isNoun && ARTICLES[base]?.has(article.toLowerCase()) ? [noun, ...rest].join(" ") : text;
}

/** A space or a dictionary says where words start and end in these scripts: "いい" isn't in "いいえ". */
function listUnspacedPieces({ language, line }: { language: string; line: string }): string[] {
  return line
    .split(/\s+/u)
    .flatMap((part) => segmentWords(part))
    .flatMap((piece) => toLineKey({ language, text: piece }).replaceAll(" ", "") || []);
}

type IndexedWord<TWord> = { index: number; key: string; word: TWord };

function findRuns<TWord>({
  pieces,
  separator,
  words,
}: {
  pieces: readonly string[];
  separator: string;
  words: { byKey: ReadonlyMap<string, IndexedWord<TWord>[]>; longest: number };
}): IndexedWord<TWord>[] {
  const runs = new Set<string>();

  for (const start of pieces.keys()) {
    let run = "";

    for (const piece of pieces.slice(start)) {
      run = run ? `${run}${separator}${piece}` : piece;

      if (run.length > words.longest) {
        break;
      }

      runs.add(run);
    }
  }

  return [...runs].flatMap((run) => words.byKey.get(run) ?? []);
}

function indexWords<TWord>(words: readonly IndexedWord<TWord>[]) {
  return {
    byKey: Map.groupBy(words, (word) => word.key),
    longest: words.reduce((longest, { key }) => Math.max(longest, key.length), 0),
  };
}

/**
 * Finds which words and phrases a line uses: whole and in the form they were taught, but for a
 * noun's article. It decides both whether a lesson uses what it teaches and which lines bring a
 * word back, so every word a lesson teaches has a line to come back on.
 */
export function createWordFinder<TWord extends { text: string }>({
  language,
  words,
}: {
  language: string;
  words: readonly TWord[];
}): (line: string) => TWord[] {
  const keyed = words
    .map((word, index) => ({
      index,
      key: toLineKey({ language, text: withoutArticle({ language, text: word.text }) }).trim(),
      word,
    }))
    .filter(({ key }) => key);

  const spaced = indexWords(keyed.filter(({ word }) => !NO_SPACE_SCRIPT.test(word.text)));

  const unspaced = indexWords(
    keyed
      .filter(({ word }) => NO_SPACE_SCRIPT.test(word.text))
      .map((word) => ({ ...word, key: word.key.replaceAll(" ", "") })),
  );

  return (line) => {
    const key = toLineKey({ language, text: line }).trim();
    const found = findRuns({ pieces: key.split(" "), separator: " ", words: spaced });

    if (unspaced.longest > 0) {
      const whole = key.replaceAll(" ", "");
      const pieces = listUnspacedPieces({ language, line });

      // A symbol such as "½" is no piece, so the words around it would look side by side.
      found.push(
        ...findRuns({ pieces, separator: "", words: unspaced }).filter((word) =>
          whole.includes(word.key),
        ),
      );
    }

    return found.toSorted((a, b) => a.index - b.index).map(({ word }) => word);
  };
}

export function usesWord({
  language,
  line,
  word,
}: {
  language: string;
  line: string;
  word: string;
}): boolean {
  return createWordFinder({ language, words: [{ text: word }] })(line).length > 0;
}
