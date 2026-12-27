import { groupingMark, readLocalizedNumber } from "@zoonk/utils/localized-number";
import { evaluateFormula } from "../../activities/expression/evaluate-expression";
import { type ScreenText } from "./screen-texts";

const ROUNDING_SLACK = 0.5;
const APPROXIMATE_RELATIVE_SLACK = 0.01;
const FLOAT_SLACK = 1e-9;

const EQUALS = /(?<sign>=|≈)/u;
const PREVIOUS_RESULT = /^\s*-?\d[\d.,]*[.,]\s+/u;
const TRAILING_ARITHMETIC = /[\d\s.,+\-*/^()]+$/u;
const LEADING_PUNCTUATION = /^[\s.,]*/u;
const LEADING_NUMBER = /^\s*(?<number>-?\d[\d.,]*\d|-?\d)(?=(?<after>.?))/u;
const NUMBER_TOKEN = /\d[\d.,]*\d|\d/gu;
const BINARY_OPERATION = /[\d)]\s*[+\-*/^]\s*[\d(-]/u;
/** The left side was something this can't read, as in "2x + 3 - 3". "-3 + 5" starts with a number. */
const CONTINUES_UNREAD = /^(?:[*/^]|[+-]\s)/u;
const ATTACHED_BEFORE = /[\p{L}^_\\%]/u;
const ATTACHED_AFTER = /[\p{L}\d%^*/]/u;

const JOINED_GROUPING_MARK = /^[\s\u00A0\u202F'’]$/u;
const MARKED_THOUSANDS = /(?<![\d.,])\d{1,3}(?:[ \u00A0\u202F'’]\d{3})+(?!\d)/gu;
const RESULT_AS_PERCENT = /^\\?%/u;

function normalizeMath(text: string): string {
  return text
    .replaceAll(/\\left|\\right/gu, "")
    .replaceAll(/\\(?:times|cdot)|[×·⋅]/gu, "*")
    .replaceAll(/\\div|÷/gu, "/")
    .replaceAll("−", "-")
    .replaceAll("{,}", ",")
    .replaceAll(/\\d?frac\{(?<top>[^{}]+)\}\{(?<bottom>[^{}]+)\}/gu, "(($<top>)/($<bottom>))")
    .replaceAll(/\\[ ,;:!]/gu, " ")
    .replaceAll(String.raw`\approx`, "≈")
    .replaceAll("{", "(")
    .replaceAll("}", ")")
    .replaceAll("$", " ");
}

/** Numbers as the lesson writes them: "12 000" in Polish and "12'000" in Swiss German are one number. */
function readMath(text: string, locale: string): string {
  const math = normalizeMath(text);

  return JOINED_GROUPING_MARK.test(groupingMark(locale))
    ? math.replaceAll(MARKED_THOUSANDS, (number) => number.replaceAll(/\D/gu, ""))
    : math;
}

function toExpression(text: string, locale: string): string | null {
  const tokens = [...text.matchAll(NUMBER_TOKEN)].map((match) => match[0]);
  const parsed = tokens.map((token) => readLocalizedNumber({ locale, text: token }));

  if (parsed.some((number) => number === null)) {
    return null;
  }

  const values = parsed.map((number) => String(number?.value));

  return text
    .split(NUMBER_TOKEN)
    .map((piece, index) => `${piece}${values[index] ?? ""}`)
    .join("");
}

function getLeftExpression(segment: string): string | null {
  const run = TRAILING_ARITHMETIC.exec(segment)?.[0] ?? "";
  const leading = LEADING_PUNCTUATION.exec(run)?.[0].length ?? 0;
  const expression = run.slice(leading).trim();
  const before = segment[segment.length - run.length + leading - 1] ?? "";

  if (
    !BINARY_OPERATION.test(expression) ||
    ATTACHED_BEFORE.test(before) ||
    CONTINUES_UNREAD.test(expression)
  ) {
    return null;
  }

  return expression;
}

function getRightNumber(segment: string): string | null {
  const match = LEADING_NUMBER.exec(segment);
  const after = match?.groups?.after ?? "";
  const rest = segment.slice(match?.[0].length ?? 0).trimStart();

  if (
    !match?.groups?.number ||
    ATTACHED_AFTER.test(after) ||
    /^[+\-*/^]/u.test(rest) ||
    RESULT_AS_PERCENT.test(rest)
  ) {
    return null;
  }

  return match.groups.number;
}

type Equation = { expression: string; error: string | null };

function checkEquation({
  approximate,
  left,
  locale,
  right,
}: {
  approximate: boolean;
  left: string;
  locale: string;
  right: string;
}): Equation | null {
  const expression = toExpression(left, locale);
  const stated = readLocalizedNumber({ locale, text: right.replace(/^-/u, "") });

  if (!expression || !stated) {
    return null;
  }

  const result = evaluateFormula(expression, {});
  const statedValue = right.startsWith("-") ? -stated.value : stated.value;

  if (!result.ok) {
    return null;
  }

  const rounding = ROUNDING_SLACK * 10 ** -stated.fractionDigits;
  const slack = approximate ? Math.abs(result.value) * APPROXIMATE_RELATIVE_SLACK : 0;
  const allowed = Math.max(rounding, slack) + Math.abs(statedValue) * FLOAT_SLACK;

  const error =
    Math.abs(result.value - statedValue) <= allowed
      ? null
      : `"${left} = ${right}" is wrong: it gives ${Number(result.value.toPrecision(10))}.`;

  return { error, expression: expression.replaceAll(/\s/gu, "") };
}

function readEquations({ locale, text }: { locale: string; text: string }): Equation[] {
  const parts = readMath(text, locale).split(EQUALS);

  return parts.flatMap((segment, index) => {
    const sign = parts[index + 1];
    const next = parts[index + 2];

    if (index % 2 !== 0 || sign === undefined || next === undefined) {
      return [];
    }

    const left = getLeftExpression(index === 0 ? segment : segment.replace(PREVIOUS_RESULT, ""));
    const right = getRightNumber(next);

    if (!left || !right) {
      return [];
    }

    return checkEquation({ approximate: sign === "≈", left, locale, right }) ?? [];
  });
}

/** `locale` is the one the lesson writes its numbers in (`getContentFormattingLocale`). */
export function findArithmeticErrors({
  answers = [],
  locale,
  role,
  text,
}: {
  answers?: readonly string[];
  locale: string;
  role?: ScreenText["role"];
  text: string;
}): string[] {
  if (role === "distractor") {
    return [];
  }

  const equations = readEquations({ locale, text });

  if (!equations.some(({ error }) => error)) {
    return [];
  }

  const answersToCheck = role === "question" ? answers : [];
  const corrections = answersToCheck.flatMap((answer) => readEquations({ locale, text: answer }));

  const corrected = new Set(
    corrections.filter(({ error }) => !error).map(({ expression }) => expression),
  );

  const errors: string[] = [];

  for (const { error, expression } of equations.toReversed()) {
    if (!error && (role === "feedback" || role === "answer")) {
      corrected.add(expression);
    }

    if (error && !corrected.has(expression)) {
      errors.push(error);
    }
  }

  return errors.toReversed();
}

export function readNumbers({ locale, text }: { locale: string; text: string }): number[] {
  return [...readMath(text, locale).matchAll(NUMBER_TOKEN)].flatMap(
    (match) => readLocalizedNumber({ locale, text: match[0] })?.value ?? [],
  );
}
