import { toGraphemes } from "./graphemes";
import { getBaseLanguage, getScript } from "./languages";
import { countReadingLessons } from "./reading-lessons";
import { WORD_SCRIPTS, codeOf, listBasicSigns, listCharacters } from "./script-sign-sets";

const MAX_SIGNS = 10;
/** What a word that needs many signs still leaves for each lesson to come. */
const MIN_SIGNS = 3;
/** Where lessons go on past the basic set, each teaches a middling number. */
const OPEN_ENDED_SIGNS = 8;
/** A word learned whole asks for more than a letter does. */
const MAX_WHOLE_WORDS = 6;

const LETTER = /\p{L}/u;
const MARK = /\p{M}/u;
const SIGN = /[\p{L}\p{M}ー]/u;
const HAN = /[\p{Script=Han}々]+/gu;
/** Short vowels Arabic and Hebrew readers do without, and Arabic's stretched line. */
const UNWRITTEN = /[\u0591-\u05C7]|[\u064B-\u0652]|\u0640|\u0670/gu;
const KATAKANA = /[\p{Script=Katakana}ー]/u;
const LATIN = /\p{Script=Latin}/u;

/**
 * Another shape of a letter learned as itself: at the end of a word, or carrying a glottal stop.
 */
const OTHER_SHAPES = new Map([
  ["ך", "כ"],
  ["ם", "מ"],
  ["ן", "נ"],
  ["ף", "פ"],
  ["ץ", "צ"],
  ["ς", "σ"],
  ["أ", "ا"],
  ["إ", "ا"],
  ["آ", "ا"],
  ["ؤ", "و"],
  ["ئ", "ي"],
  ["ي", "ی"],
]);

const HANGUL_CONSONANTS = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const HANGUL_VOWELS = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ";

/** What can close a block, in Unicode's order; two letters there are read one by one. */
const HANGUL_ENDINGS =
  "ㄱ ㄲ ㄱㅅ ㄴ ㄴㅈ ㄴㅎ ㄷ ㄹ ㄹㄱ ㄹㅁ ㄹㅂ ㄹㅅ ㄹㅌ ㄹㅍ ㄹㅎ ㅁ ㅂ ㅂㅅ ㅅ ㅆ ㅇ ㅈ ㅊ ㅋ ㅌ ㅍ ㅎ".split(
    " ",
  );

/** Where Unicode keeps the pieces a block comes apart into, and what each is written as alone. */
const HANGUL_PIECES = [
  { first: "\u1100", letters: listCharacters(HANGUL_CONSONANTS) },
  { first: "\u1161", letters: listCharacters(HANGUL_VOWELS) },
  { first: "\u11A8", letters: HANGUL_ENDINGS },
];

/** A Korean block as the letters it's built from: "한" is ㅎ, ㅏ and ㄴ. */
function toHangulLetter(char: string): string[] {
  const letters = HANGUL_PIECES.map(
    (pieces) => pieces.letters[codeOf(char) - codeOf(pieces.first)],
  ).find(Boolean);

  return listCharacters(letters ?? char);
}

const ETHIOPIC_ROW = 8;

/**
 * An Ethiopic sign is a consonant's own shape bent for each vowel, so its row is what's learned.
 */
function toEthiopicRow(char: string): string {
  return String.fromCodePoint(codeOf(char) - (codeOf(char) % ETHIOPIC_ROW));
}

/** The basic letter a shape belongs to: Persian writes the "ي" of Arabic as "ی". */
function toBasicLetter({ basic, char }: { basic: ReadonlySet<string>; char: string }): string {
  const letter = OTHER_SHAPES.get(char);

  if (basic.has(char) || letter === undefined) {
    return char;
  }

  const next = OTHER_SHAPES.get(letter);
  return next !== undefined && basic.has(next) ? next : letter;
}

function toSign({
  basic,
  char,
  script,
}: {
  basic: ReadonlySet<string>;
  char: string;
  script: string;
}): string[] {
  if (script === "Kore") {
    return toHangulLetter(char);
  }

  return [script === "Ethi" ? toEthiopicRow(char) : toBasicLetter({ basic, char })];
}

/** Kana and Greek letters come apart from their marks ("が" is "か" and the voicing mark). */
function takeApart({ script, text }: { script: string; text: string }): string {
  if (script === "Jpan" || script === "Kore") {
    return text.normalize("NFD");
  }

  return script === "Grek"
    ? text.normalize("NFD").replaceAll(/\p{M}/gu, "")
    : text.normalize("NFC");
}

/** A text as its readers write it, with or without the marks that spell Arabic's short vowels. */
export function withoutShortVowels(text: string): string {
  return text.normalize("NFC").replaceAll(UNWRITTEN, "");
}

/**
 * What someone has to know to read a text: its letters and marks, a Chinese word whole, a Japanese
 * word's kanji together.
 *
 * @internal
 */
export function listSigns({ language, text }: { language: string; text: string }): string[] {
  const script = getScript(language);
  const written = withoutShortVowels(text.toLowerCase());

  if (WORD_SCRIPTS.has(script)) {
    return [...new Set(written.match(HAN))];
  }

  const basic = new Set(listBasicSigns(language));
  const kanji = script === "Jpan" ? written.match(HAN) : null;

  const letters = listCharacters(takeApart({ script, text: written.replaceAll(HAN, "") }))
    .filter((char) => SIGN.test(char) && !LATIN.test(char))
    .flatMap((char) => toSign({ basic, char, script }));

  return [...new Set([...letters, ...(kanji ?? [])])].filter(Boolean);
}

/** A reading lesson's sign, as code keeps track of it and as its card shows it. */
type ReadingSign = { sign: string; symbol: string };

/** The letters a mark goes on, for the ones that don't go on every letter. */
const MARKED_LETTERS: Record<string, string> = {
  "\u093C": "जफडक",
  "\u0A3C": "ਸਜਫ",
  "\u3099": "かさたはカサタハ",
  "\u309A": "はハ",
};

/**
 * A mark is shown on a letter: the syllable a chapter's word has it in, or one on a known letter.
 */
function showSign({
  known,
  language,
  sign,
  words,
}: {
  known: ReadonlySet<string>;
  language: string;
  sign: string;
  words: readonly string[];
}): string {
  if (!MARK.test(sign)) {
    return sign;
  }

  const syllable = words
    .flatMap((word) => toGraphemes(word.normalize("NFC")))
    .filter((part) => {
      const signs = listSigns({ language, text: part });
      return signs.includes(sign) && signs.every((other) => known.has(other));
    })
    .toSorted((one, other) => one.length - other.length)[0];

  if (syllable) {
    return syllable;
  }

  const row = MARKED_LETTERS[sign];
  const letters = row ? listCharacters(row) : [...known];
  const carrier = letters.find((letter) => known.has(letter) && LETTER.test(letter));

  return carrier ? `${carrier}${sign}`.normalize("NFC") : sign;
}

/** Hiragana, then katakana: a lesson never mixes the two, and `start` says which one it's in. */
function listOpenSigns({
  language,
  left,
  start,
}: {
  language: string;
  left: readonly string[];
  start: number;
}): string[] {
  const ordered = [...left.slice(start), ...left.slice(0, start)];
  const isKatakana = KATAKANA.test(ordered[0] ?? "");

  return getBaseLanguage(language) === "ja"
    ? ordered.filter((sign) => KATAKANA.test(sign) === isKatakana)
    : ordered;
}

/**
 * A lesson's share of the signs no other lesson teaches: how many, how far a word may take it past
 * them, and where in the script's order it starts, past what the unwritten ones before it teach.
 */
function getShare({
  left,
  lesson,
  lessons,
  others,
}: {
  left: number;
  lesson: number;
  lessons: number;
  others: readonly number[];
}): { limit: number; size: number; start: number } {
  const unwrittenBefore = lesson - 1 - others.filter((other) => other < lesson).length;

  if (!Number.isFinite(lessons)) {
    return { limit: MAX_SIGNS, size: OPEN_ENDED_SIGNS, start: unwrittenBefore * OPEN_ENDED_SIGNS };
  }

  const lessonsLeft = Math.max(1, lessons - others.length);
  const size = Math.ceil(left / lessonsLeft);

  return {
    limit: Math.max(size, Math.min(MAX_SIGNS, left - (lessonsLeft - 1) * MIN_SIGNS)),
    size,
    start: Math.floor((unwrittenBefore * left) / lessonsLeft),
  };
}

function isReadable({
  known,
  language,
  word,
}: {
  known: ReadonlySet<string>;
  language: string;
  word: string;
}): boolean {
  const signs = listSigns({ language, text: word });
  return signs.length > 0 && signs.every((sign) => known.has(sign));
}

/** How many of a course's first chapters it takes to teach the signs that spell every sound. */
export function countBasicSignLessons(pair: {
  readerLanguage: string;
  targetLanguage: string;
}): number {
  const basic = listBasicSigns(pair.targetLanguage) ?? [];
  const katakana = basic.filter((sign) => KATAKANA.test(sign)).length;

  // Katakana starts in a lesson of its own, however few signs are left for the one before.
  const lessons = [basic.length - katakana, katakana].reduce(
    (total, signs) => total + Math.ceil(signs / OPEN_ENDED_SIGNS),
    0,
  );

  return Math.min(countReadingLessons(pair), lessons);
}

export type ReadingLessonSigns = {
  /** The script's whole basic set is taught once this lesson is done. */
  completes: boolean;
  signs: ReadingSign[];
  /**
   * The chapter's words a learner can read with these signs and the ones before, shortest first.
   */
  words: string[];
};

/**
 * What reading lesson `lesson` teaches: signs of the chapter's own words first, whole words at a
 * time so the learner reads them at the end, then the next ones of the script's basic set. Never a
 * sign of another lesson's, whichever of them is written first. One that has its signs keeps them.
 */
export function pickReadingSigns({
  learnerLanguage,
  lesson,
  picks,
  targetLanguage: language,
  words,
}: {
  learnerLanguage: string;
  lesson: number;
  /** The signs of every lesson that has them, by its place in the course. */
  picks: ReadonlyMap<number, readonly string[]>;
  targetLanguage: string;
  /** The chapter's words, in the order it taught them. */
  words: readonly string[];
}): ReadingLessonSigns {
  const listTaught = (isTaught: (other: number) => boolean) =>
    [...picks].flatMap(([other, signs]) =>
      isTaught(other) ? signs.flatMap((text) => listSigns({ language, text })) : [],
    );

  const basic = listBasicSigns(language);
  const taken = new Set(listTaught((other) => other !== lesson));
  const left = (basic ?? []).filter((sign) => !taken.has(sign));

  const { limit, size, start } = getShare({
    left: left.length,
    lesson,
    lessons: countReadingLessons({ readerLanguage: learnerLanguage, targetLanguage: language }),
    others: [...picks.keys()].filter((other) => other !== lesson),
  });

  const open = listOpenSigns({ language, left, start });
  // Past the basic set, words are learned whole, once the lessons before have taught what's left.
  const wholeWords = start >= left.length;
  const known = new Set([...listTaught((other) => other < lesson), ...(wholeWords ? left : [])]);

  const signs = picks.has(lesson)
    ? listTaught((other) => other === lesson)
    : takeSigns({
        fill: wholeWords ? [] : open,
        isOpen: (sign) => (wholeWords ? !taken.has(sign) : open.includes(sign)),
        known,
        language,
        limit: wholeWords ? MAX_WHOLE_WORDS : limit,
        size: wholeWords ? MAX_WHOLE_WORDS : size,
        words,
      });

  const reads = new Set([...known, ...signs]);

  return {
    completes: basic !== null && basic.every((sign) => reads.has(sign)),
    signs: signs.map((sign) => ({
      sign,
      symbol: showSign({ known: reads, language, sign, words }),
    })),
    words: words
      .filter((word) => isReadable({ known: reads, language, word }))
      .toSorted((one, other) => one.length - other.length),
  };
}

function takeSigns({
  fill,
  isOpen,
  known,
  language,
  limit,
  size,
  words,
}: {
  fill: readonly string[];
  isOpen: (sign: string) => boolean;
  known: ReadonlySet<string>;
  language: string;
  limit: number;
  size: number;
  words: readonly string[];
}): string[] {
  const picked = new Set<string>();

  for (const word of words) {
    const missing = listSigns({ language, text: word }).filter(
      (sign) => !known.has(sign) && !picked.has(sign),
    );

    if (
      picked.size < size &&
      picked.size + missing.length <= limit &&
      missing.every((sign) => isOpen(sign))
    ) {
      missing.forEach((sign) => picked.add(sign));
    }
  }

  for (const sign of fill) {
    if (picked.size < size) {
      picked.add(sign);
    }
  }

  return [...picked];
}
