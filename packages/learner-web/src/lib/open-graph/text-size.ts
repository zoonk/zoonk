import { getContentLocale } from "@zoonk/utils/locale";
import { getOpenGraphPieces } from "./word-break";

const SMALLEST_SIZE = 36;
const SIZE_STEP = 2;

const WORD_SPACE_EM = 0.25;

/** A word that fills its line to the last pixel wraps. */
const WORD_SLACK = 1.03;

/** Geist's letters by kind at a title's weight: one average is short for a word such as "mesmo". */
const LETTER_EM = { capital: 0.66, slim: 0.35, usual: 0.55, wide: 0.85 };

const FULL_EM = 1;

const WIDE_SCRIPT = /[\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}＀-￯]/u;

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** Wide scripts take a full em; `narrow` is what any other letter takes. */
export function countEms({ narrow, text }: { narrow: number; text: string }): number {
  return Array.from(graphemes.segment(text), ({ segment }) => segment).reduce(
    (sum, char) => sum + (WIDE_SCRIPT.test(char) ? FULL_EM : narrow),
    0,
  );
}

function getLetterEm(letter: string): number {
  if (/[mwMW]/u.test(letter)) {
    return LETTER_EM.wide;
  }

  if (/[fijlrt.,:;!'’|]/u.test(letter)) {
    return LETTER_EM.slim;
  }

  return countEms({
    narrow: /\p{Lu}/u.test(letter) ? LETTER_EM.capital : LETTER_EM.usual,
    text: letter,
  });
}

function getWordEms(word: string): number {
  let ems = 0;

  for (const letter of word) {
    ems += getLetterEm(letter);
  }

  return ems * WORD_SLACK;
}

/** How many lines the words take, filled one after another as Satori fills them. */
function getLines({
  language,
  size,
  text,
  width,
}: {
  language: string;
  size: number;
  text: string;
  width: number;
}): number {
  const room = width / size;
  const space = getContentLocale(language) === "ja" ? 0 : WORD_SPACE_EM;
  const words = getOpenGraphPieces({ language, text }).map((piece) => getWordEms(piece));

  const { lines } = words.reduce(
    ({ lines: count, used }, word) =>
      used + space + word <= room
        ? { lines: count, used: used + space + word }
        : { lines: word <= room ? count + 1 : Infinity, used: word },
    { lines: 0, used: Infinity },
  );

  return lines;
}

/** The largest size whose every word fits its line and whose lines, each text on its own, all fit. */
export function getOpenGraphTextSize({
  height,
  language,
  largest,
  lineHeight,
  texts,
  width,
}: {
  height: number;
  language: string;
  largest: number;
  lineHeight: number;
  texts: string[];
  width: number;
}): number {
  let size = largest;

  while (
    size > SMALLEST_SIZE &&
    texts.reduce((sum, text) => sum + getLines({ language, size, text, width }), 0) *
      size *
      lineHeight >
      height
  ) {
    size -= SIZE_STEP;
  }

  return size;
}
