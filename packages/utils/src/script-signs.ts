import { toGraphemes } from "./graphemes";
import { getBaseLanguage } from "./languages";
import { countReadingLessons } from "./reading-lessons";
import { WORD_SCRIPTS, getScript, listBasicSigns, listCharacters } from "./script-sign-sets";

const MAX_SIGNS = 10;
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

/** Another shape of a letter learned as itself: at the end of a word, or carrying a glottal stop. */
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

function codeOf(sign: string): number {
  return sign.codePointAt(0) ?? 0;
}

/** A Korean block as the letters it's built from: "한" is ㅎ, ㅏ and ㄴ. */
function toHangulLetter(char: string): string[] {
  const letters = HANGUL_PIECES.map(
    (pieces) => pieces.letters[codeOf(char) - codeOf(pieces.first)],
  ).find(Boolean);

  return listCharacters(letters ?? char);
}

const ETHIOPIC_ROW = 8;

/** An Ethiopic sign is a consonant's own shape bent for each vowel, so its row is what's learned. */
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

/**
 * What someone has to know to read a text: its letters and marks, a Chinese word whole, a Japanese
 * word's kanji together.
 *
 * @internal
 */
export function listSigns({ language, text }: { language: string; text: string }): string[] {
  const script = getScript(language);
  const written = text.toLowerCase().replaceAll(UNWRITTEN, "");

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

/** A mark is shown on a letter: the syllable a chapter's word has it in, or one on a known letter. */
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

/** Hiragana, then katakana, then kanji: a lesson never mixes one with a set not started yet. */
function listOpenSigns({
  basic,
  language,
  taught,
}: {
  basic: readonly string[];
  language: string;
  taught: ReadonlySet<string>;
}): string[] {
  const left = basic.filter((sign) => !taught.has(sign));

  if (getBaseLanguage(language) !== "ja") {
    return left;
  }

  const hiragana = left.filter((sign) => !KATAKANA.test(sign));

  return hiragana.length > 0 ? hiragana : left;
}

/** How many signs a lesson teaches, so the script's last one completes it and none is empty. */
function getLessonSize({
  left,
  lesson,
  lessons,
}: {
  left: number;
  lesson: number;
  lessons: number;
}): number {
  if (!Number.isFinite(lessons)) {
    return OPEN_ENDED_SIGNS;
  }

  const lessonsLeft = Math.max(1, lessons - lesson + 1);
  return lessonsLeft === 1 ? left : Math.min(MAX_SIGNS, Math.ceil(left / lessonsLeft));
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

export type ReadingLessonSigns = {
  /** The script's whole basic set is taught once this lesson is done. */
  completes: boolean;
  signs: ReadingSign[];
  /** The chapter's words a learner can read with these signs and the ones before, shortest first. */
  words: string[];
};

/**
 * What reading lesson `lesson` teaches: signs of the chapter's own words first, whole words at a
 * time so the learner reads them at the end, then the next ones of the script's basic set.
 */
export function pickReadingSigns({
  learnerLanguage,
  lesson,
  targetLanguage: language,
  taught: taughtText,
  words,
}: {
  learnerLanguage: string;
  /** 1 for the course's first reading lesson. */
  lesson: number;
  targetLanguage: string;
  /** What the cards of the reading lessons before it showed. */
  taught: readonly string[];
  /** The chapter's words, in the order it taught them. */
  words: readonly string[];
}): ReadingLessonSigns {
  const known = new Set(taughtText.flatMap((text) => listSigns({ language, text })));
  const basic = listBasicSigns(language);
  const open = basic && listOpenSigns({ basic, language, taught: known });
  const wholeWords = !open || open.length === 0;

  const lessons = countReadingLessons({
    readerLanguage: learnerLanguage,
    targetLanguage: language,
  });

  const size = wholeWords ? MAX_WHOLE_WORDS : getLessonSize({ left: open.length, lesson, lessons });
  const limit = wholeWords ? MAX_WHOLE_WORDS : Math.max(size, MAX_SIGNS);
  const allowed = open && !wholeWords ? new Set(open) : null;
  const picked = new Set<string>();

  const missingOf = (word: string) =>
    listSigns({ language, text: word }).filter((sign) => !known.has(sign) && !picked.has(sign));

  for (const word of words) {
    const missing = missingOf(word);
    const fits = picked.size + missing.length <= limit && picked.size < size;

    if (fits && (!allowed || missing.every((sign) => allowed.has(sign)))) {
      missing.forEach((sign) => picked.add(sign));
    }
  }

  for (const sign of allowed ?? []) {
    if (picked.size < size) {
      picked.add(sign);
    }
  }

  const reads = new Set([...known, ...picked]);

  return {
    completes: basic !== null && basic.every((sign) => reads.has(sign)),
    signs: [...picked].map((sign) => ({
      sign,
      symbol: showSign({ known: reads, language, sign, words }),
    })),
    words: words
      .filter((word) => isReadable({ known: reads, language, word }))
      .toSorted((one, other) => one.length - other.length),
  };
}
