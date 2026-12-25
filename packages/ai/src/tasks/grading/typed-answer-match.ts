import { toGraphemes } from "@zoonk/utils/graphemes";
import { groupingMark, joinDigitGroups } from "@zoonk/utils/localized-number";
import { inReadingScript } from "@zoonk/utils/reading-script";
import { isRoundedAnswer } from "@zoonk/utils/rounded-answer";
import { removeAccents } from "@zoonk/utils/string";

const APOSTROPHES = /[’‘`´]/gu;
const MINUS_SIGN = /\u2212/gu;
const DECIMAL_SEPARATOR = /(?<=\d),(?=\d)/gu;
const SYMBOLS = /[^\p{L}\p{N}\p{M}\s'.-]/gu;
const STRAY_PERIOD = /\.(?!\d)/gu;
const LOOSE_CONNECTORS = /(?<=^|\s)['-]+(?=\s|$)/gu;
const WHITESPACE = /\s+/gu;
const NUMBER = /^-?(?:\d+(?:\.\d+)?|\.\d+)$/u;
const ONLY_WORDS = /^[\p{L}\p{M}\s'.-]*$/u;

const SYMBOL_SPELLINGS: readonly (readonly [RegExp, string])[] = [
  [/<=|[≦⩽]/gu, "≤"],
  [/>=|[≧⩾]/gu, "≥"],
  [/!=|<>/gu, "≠"],
  [/->/gu, "→"],
  [/[×·⋅∙]/gu, "*"],
  [/[÷∕⁄]/gu, "/"],
];

/**
 * Marks that make another answer when they change: operators ("x > 3", "2*3"), brackets ("[2, 5)"),
 * a factorial or a negation ("n!", "!done"), and the "#" of "C#". "≈", "%", units and currency
 * aren't: leaving one out says the same thing.
 */
const MEANINGFUL_SYMBOL = new RegExp(
  [
    String.raw`(?![≈~])\p{Sm}`,
    String.raw`[*/^_&@()[\]]`,
    String.raw`(?<=[\d)]|(?<![\p{L}\p{M}\p{N}])\p{L})!`,
    String.raw`(?<![\p{L}\p{N}])!(?=[\p{L}(])`,
    String.raw`(?<=\p{L})#|#(?=\p{L})`,
  ].join("|"),
  "gu",
);

const LEADING_PLUS = /^\+ (?=[\d.])/u;
const WHOLE_IN_PARENTHESES = /^\( (?<inside>[^()]*) \)$/u;

/** What's left once thousands marks are out can still be one: "1.000" in Portuguese, a decimal in English. */
const POSSIBLE_THOUSANDS = /^-?[1-9]\d{0,2}\.\d{3}$/u;

/** One letter changed in a shorter word often makes another one: "morality" and "mortality". */
const MIN_LENGTH_FOR_PLAIN_SLIP = 10;
const ALPHABETIC_WORD = /^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{M}'-]+$/u;

const MIN_LENGTH_FOR_ONE_EDIT = 4;
const MIN_LENGTH_FOR_TWO_EDITS = 8;

export type TypedAnswerMatch =
  | { kind: "exact" | "typo" | "close" | "rounded"; acceptedAnswer: string }
  | { kind: "none"; acceptedAnswer: null };

function spaces(match: string): string {
  return " ".repeat(match.length);
}

function separateWords(text: string): string {
  return text
    .replaceAll(APOSTROPHES, "'")
    .replaceAll(MINUS_SIGN, "-")
    .replaceAll(DECIMAL_SEPARATOR, ".")
    .replaceAll(SYMBOLS, spaces)
    .replaceAll(STRAY_PERIOD, " ")
    .replaceAll(LOOSE_CONNECTORS, spaces);
}

/** Offsets in the original answer, before casing and NFC can change its length. */
export function answerWordSpans(text: string) {
  return Array.from(separateWords(text).matchAll(/\S+/gu), ({ index, 0: word }) => ({
    end: index + word.length,
    start: index,
  }));
}

/**
 * Accents stay because they change words in several languages ("e" and "é" in Portuguese), a
 * decimal comma becomes a point so "1,5" and "1.5" match, and a minus sign keeps "−3" apart from "3". `locale` sets the casing rules.
 */
export function normalizeTypedAnswer(text: string, locale = "und"): string {
  return separateWords(text.normalize("NFC").toLocaleLowerCase(locale))
    .replaceAll(WHITESPACE, " ")
    .trim();
}

function keepMeaningfulSymbols(text: string): string {
  const spelled = SYMBOL_SPELLINGS.reduce(
    (result, [pattern, symbol]) => result.replaceAll(pattern, symbol),
    text.replaceAll(APOSTROPHES, "'").replaceAll(MINUS_SIGN, "-"),
  );

  const kept = new Set(Array.from(spelled.matchAll(MEANINGFUL_SYMBOL), ({ index }) => index));

  return spelled
    .replaceAll(DECIMAL_SEPARATOR, ".")
    .replaceAll(SYMBOLS, (symbol, index: number) => (kept.has(index) ? ` ${symbol} ` : " "))
    .replaceAll(STRAY_PERIOD, " ")
    .replaceAll(LOOSE_CONNECTORS, " ");
}

/**
 * Which answer someone typed, for telling two answers apart: unlike `normalizeTypedAnswer`, which
 * reads only words, "x > 3" and "x < 3" are two answers here.
 */
export function toTypedAnswerKey(text: string, locale = "und"): string {
  return keepMeaningfulSymbols(text.normalize("NFC").toLocaleLowerCase(locale))
    .replaceAll(WHITESPACE, " ")
    .trim()
    .replace(LEADING_PLUS, "")
    .replace(WHOLE_IN_PARENTHESES, "$<inside>");
}

function parseNumber(normalized: string): number | null {
  return NUMBER.test(normalized) ? Number(normalized) : null;
}

function getAllowedEdits(length: number): number {
  if (length >= MIN_LENGTH_FOR_TWO_EDITS) {
    return 2;
  }

  return length >= MIN_LENGTH_FOR_ONE_EDIT ? 1 : 0;
}

function getCell(rows: number[][], row: number, column: number): number {
  return rows[row]?.[column] ?? Number.POSITIVE_INFINITY;
}

/** Optimal string alignment distance: a swap of two neighboring letters counts once. */
function getEditDistance(source: string, target: string): number {
  const from = toGraphemes(source);
  const to = toGraphemes(target);

  const rows = Array.from({ length: from.length + 1 }, (_, row) =>
    Array.from({ length: to.length + 1 }, (__, column) => Math.max(row, column)),
  );

  for (let row = 1; row <= from.length; row += 1) {
    for (let column = 1; column <= to.length; column += 1) {
      const cost = from[row - 1] === to[column - 1] ? 0 : 1;

      const isSwap =
        row > 1 &&
        column > 1 &&
        from[row - 1] === to[column - 2] &&
        from[row - 2] === to[column - 1];

      const best = Math.min(
        getCell(rows, row - 1, column) + 1,
        getCell(rows, row, column - 1) + 1,
        getCell(rows, row - 1, column - 1) + cost,
        isSwap ? getCell(rows, row - 2, column - 2) + 1 : Number.POSITIVE_INFINITY,
      );

      rows[row]?.splice(column, 1, best);
    }
  }

  return getCell(rows, from.length, to.length);
}

/** Every letter is the accepted one, or that letter without its accent. */
function onlyMissesAccents(answer: string, accepted: string): boolean {
  const typed = toGraphemes(answer);
  const right = toGraphemes(accepted);

  return (
    typed.length === right.length &&
    right.every((letter, index) => [letter, removeAccents(letter)].includes(typed[index] ?? ""))
  );
}

/** One letter missing, extra or swapped with its neighbor, after the first letter of a long word. */
function isPlainSlip(answer: string, accepted: string): boolean {
  const typed = toGraphemes(removeAccents(answer));
  const right = toGraphemes(removeAccents(accepted));
  const isSwap = [...typed].toSorted().join("") === [...right].toSorted().join("");

  return (
    ALPHABETIC_WORD.test(answer) &&
    ALPHABETIC_WORD.test(accepted) &&
    Math.min(typed.length, right.length) >= MIN_LENGTH_FOR_PLAIN_SLIP &&
    typed[0] === right[0] &&
    (typed.length !== right.length || isSwap) &&
    getEditDistance(typed.join(""), right.join("")) === 1
  );
}

/** Numbers and symbols never count as slips: "1985" and "1986" are different answers. */
function isOnlyWords(text: string): boolean {
  return ONLY_WORDS.test(text);
}

/** A slip that can't be mistaken for another term, so code can accept it: at most one per answer. */
function isTypo(answer: string, accepted: string): boolean {
  if (!isOnlyWords(answer) || !isOnlyWords(accepted)) {
    return false;
  }

  if (onlyMissesAccents(answer, accepted)) {
    return true;
  }

  const typed = answer.split(" ");
  const right = accepted.split(" ");
  const changed = right.flatMap((word, index) => (typed[index] === word ? [] : [index]));
  const [slip] = changed;

  return (
    typed.length === right.length &&
    slip !== undefined &&
    changed.length === 1 &&
    isPlainSlip(typed[slip] ?? "", right[slip] ?? "")
  );
}

/** Spelled almost alike, as a slip and another term both are: "hypotension" and "hypertension". */
function isClose(answer: string, accepted: string): boolean {
  if (!isOnlyWords(answer) || !isOnlyWords(accepted)) {
    return false;
  }

  const typed = removeAccents(answer);
  const right = removeAccents(accepted);

  return getEditDistance(typed, right) <= getAllowedEdits(Math.min(typed.length, right.length));
}

function isRounded(answer: string, accepted: string): boolean {
  const answerNumber = parseNumber(answer);
  const acceptedNumber = parseNumber(accepted);

  return (
    answerNumber !== null &&
    acceptedNumber !== null &&
    isRoundedAnswer({ expected: acceptedNumber, value: answer })
  );
}

function isSameNumber(answer: string, accepted: string): boolean {
  if (POSSIBLE_THOUSANDS.test(answer) || POSSIBLE_THOUSANDS.test(accepted)) {
    return false;
  }

  const answerNumber = parseNumber(answer);
  return answerNumber !== null && answerNumber === parseNumber(accepted);
}

function isSame(answer: string, accepted: string): boolean {
  return answer === accepted || isSameNumber(answer, accepted);
}

/**
 * Turkish lowercases "I" to "ı" and "İ" to "i", so an answer also matches in Turkish casing:
 * "ışık" for "Işık", "izmir" for "İzmir". Written in lowercase, "ı" and "i" stay different letters.
 */
const CASE_LOCALES = ["und", "tr"] as const;

function toCaseKeys(text: string, locales: readonly string[] = CASE_LOCALES): string[] {
  return locales.map((locale) => toTypedAnswerKey(text, locale));
}

const CYRILLIC_LETTER = /\p{Script=Cyrillic}/u;

/**
 * Serbian typed in Latin matches its Cyrillic answer by comparing both in Latin. Two answers in the
 * same script compare as written, so "ињекција" never passes for "инјекција". Latin written from
 * Cyrillic has no Turkish letters, so it compares in plain casing: "ındija" isn't "Индија".
 */
function inSharedScript({
  accepted,
  answer,
  language,
}: {
  accepted: string;
  answer: string;
  language: string;
}): { accepted: string; answer: string; locales?: readonly string[] } {
  if (CYRILLIC_LETTER.test(answer) === CYRILLIC_LETTER.test(accepted)) {
    return { accepted, answer };
  }

  return {
    accepted: inReadingScript({ language, script: "Latn", text: accepted }),
    answer: inReadingScript({ language, script: "Latn", text: answer }),
    locales: ["und"],
  };
}

/**
 * "typo" is a slip the caller may accept with a note; "close" could as well be another term, so only
 * a model can accept it; "rounded" is a number rounded to the places typed, which the caller may
 * accept outside language practice.
 */
export function matchTypedAnswer({
  acceptedAnswers,
  answer,
  language,
}: {
  acceptedAnswers: readonly string[];
  answer: string;
  /**
   * The language the accepted answers are written in: whether "1,000" is a thousand, and which
   * other script an answer may be typed in.
   */
  language: string;
}): TypedAnswerMatch {
  if (!toCaseKeys(answer)[0]) {
    return { acceptedAnswer: null, kind: "none" };
  }

  const mark = groupingMark(language);

  const candidates = acceptedAnswers
    .map((accepted) => {
      const compared = inSharedScript({ accepted, answer, language });
      const { locales } = compared;

      return {
        accepted,
        answerKeys: toCaseKeys(joinDigitGroups({ mark, text: compared.answer }), locales),
        isAsWritten: toCaseKeys(compared.answer, locales).some(
          (key, index) => key === toCaseKeys(compared.accepted, locales)[index],
        ),
        keys: toCaseKeys(joinDigitGroups({ mark, text: compared.accepted }), locales),
      };
    })
    .filter((candidate) => Boolean(candidate.keys[0]));

  const findCandidate = (matches: (answer: string, accepted: string) => boolean) =>
    candidates.find((candidate) =>
      candidate.answerKeys.some((key, index) => matches(key, candidate.keys[index] ?? "")),
    );

  const exact = candidates.find((candidate) => candidate.isAsWritten) ?? findCandidate(isSame);

  if (exact) {
    return { acceptedAnswer: exact.accepted, kind: "exact" };
  }

  const typo = findCandidate(isTypo);

  if (typo) {
    return { acceptedAnswer: typo.accepted, kind: "typo" };
  }

  const close = findCandidate(isClose);

  if (close) {
    return { acceptedAnswer: close.accepted, kind: "close" };
  }

  const rounded = findCandidate(isRounded);

  return rounded
    ? { acceptedAnswer: rounded.accepted, kind: "rounded" }
    : { acceptedAnswer: null, kind: "none" };
}
