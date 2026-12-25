import { NO_SPACE_SCRIPT, removeAccents } from "@zoonk/utils/string";

const EMAIL_DOMAIN = /(?<=[^\s@])@\S*/gu;
const NOT_LETTERS = /[^\p{L}\p{M}]+/u;
const LETTER = /[\p{L}\p{M}]/u;
const HANGUL = /\p{Script=Hangul}/u;
const ONLY_KANA = /^[\p{Script_Extensions=Hiragana}\p{Script_Extensions=Katakana}]+$/u;
const ONE_LETTER = /^.$/su;
const ONE_KANJI = /^\p{Script=Han}$/u;
const HONORIFIC = /^(?:様|さま|さん|氏|先生|女士|小姐)/u;
const MIN_SPACED_TITLE_NAME = 3;

const wordSegmenter = new Intl.Segmenter("ja", { granularity: "word" });

/** Without case or accents, and as long as `text`, so a place in one is the same place in the other. */
function fold(text: string): string {
  return text.replaceAll(/./gsu, (char) => {
    const folded = removeAccents(char).toLowerCase();
    return folded.length === char.length ? folded : char;
  });
}

/** Thai or Japanese writes no spaces, and Korean joins its particles to a name ("민수님의"). */
function isWrittenJoined(text: string): boolean {
  return NO_SPACE_SCRIPT.test(text) || HANGUL.test(text);
}

/**
 * Patterns for a name's words, and for all of it as text spaces or joins it ("林 花子様", "林花子様").
 * Of an email only what's before the @: "com" is an everyday word in Portuguese.
 */
function toPatterns(name: string): string[] {
  const words = fold(name.normalize("NFKC").replaceAll(EMAIL_DOMAIN, " "))
    .split(NOT_LETTERS)
    .filter(Boolean);

  return [...words, words.join(isWrittenJoined(name) ? String.raw`\s*` : String.raw`\s+`)];
}

function listPatterns(names: readonly string[]): string[] {
  return [...new Set(names.flatMap((name) => toPatterns(name)))].filter(Boolean);
}

function continuesWord(char: string | undefined): boolean {
  return char !== undefined && LETTER.test(char) && !isWrittenJoined(char);
}

function listWordEdges(text: string): Set<number> {
  const starts = Array.from(wordSegmenter.segment(text), ({ index }) => index);
  return new Set([...starts, text.length]);
}

/**
 * A name written joined to its neighbors counts anywhere, except two kinds that are often part of an
 * ordinary word: one in kana alone ("リン" in "リンク") and one kanji ("林" in "森林").
 */
function isNameAt({
  edges,
  name,
  start,
  text,
}: {
  edges: ReadonlySet<number>;
  name: string;
  start: number;
  text: string;
}): boolean {
  const end = start + name.length;
  const isHonored = HONORIFIC.test(text.slice(end));

  if (ONE_LETTER.test(name)) {
    return ONE_KANJI.test(name) && isHonored;
  }

  if (ONLY_KANA.test(name)) {
    return isHonored || (edges.has(start) && edges.has(end));
  }

  return isWrittenJoined(name) || !(continuesWord(text[start - 1]) || continuesWord(text[end]));
}

/** Case-insensitive on folded text too, since Greek writes the last letter of "Νικος" its own way. */
function findNames(text: string, names: readonly string[]): { name: string; start: number }[] {
  const edges = listWordEdges(text);

  return listPatterns(names)
    .flatMap((pattern) => [...text.matchAll(new RegExp(pattern, "giu"))])
    .map((match) => ({ name: match[0], start: match.index }))
    .filter(({ name, start }) => isNameAt({ edges, name, start, text }));
}

/** `names` are as people or files write them: full names, or the address someone writes from. */
export function withoutNames(text: string, names: readonly string[]): string {
  const normalized = text.normalize("NFKC");

  return findNames(fold(normalized), names).reduce(
    (rest, { name, start }) =>
      `${rest.slice(0, start)}${" ".repeat(name.length)}${rest.slice(start + name.length)}`,
    normalized,
  );
}

/** Two letters of a name are too often a word of their own ("de", "an") to reject a text for. */
export function hasName(text: string, names: readonly string[]): boolean {
  return findNames(fold(text.normalize("NFKC")), names).some(
    ({ name }) => isWrittenJoined(name) || name.length >= MIN_SPACED_TITLE_NAME,
  );
}
