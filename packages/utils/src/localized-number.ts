import { getFormattingLocale } from "./locale";

const DEFAULT_FRACTION_DIGITS = 2;
const MINUS_SIGN = "\u2212";
const TEN = 10;
const THOUSAND = 1000;
export const MAX_FRACTION_DIGITS = 20;

const DECIMAL_SAMPLE = 1.5;

const formatters = new Map<string, Intl.NumberFormat>();

export function getNumberFormatter(
  locale: string,
  options: Intl.NumberFormatOptions,
): Intl.NumberFormat {
  /* A number that reads as zero takes no sign, though -0 and -0.0001 at two decimals are negative. */
  return getCachedNumberFormat(getFormattingLocale(locale), {
    signDisplay: "negative",
    ...options,
  });
}

export function getCachedNumberFormat(
  locale: string,
  options: Intl.NumberFormatOptions,
): Intl.NumberFormat {
  const key = `${locale}:${JSON.stringify(options)}`;
  const cached = formatters.get(key);

  if (cached) {
    return cached;
  }

  const formatter = new Intl.NumberFormat(locale, options);

  formatters.set(key, formatter);
  return formatter;
}

/** Rounded for display only; grading always uses the full value. */
export function formatLocalizedNumber({
  compact = false,
  grouping = true,
  locale,
  maximumFractionDigits = DEFAULT_FRACTION_DIGITS,
  percent = false,
  signed = false,
  value,
}: {
  compact?: boolean;
  grouping?: boolean;
  locale: string;
  maximumFractionDigits?: number;
  /** Writes a ratio as a percent: 0.3 reads "30%". */
  percent?: boolean;
  signed?: boolean;
  value: number;
}): string {
  const digits = Math.min(Math.max(Math.round(maximumFractionDigits), 0), MAX_FRACTION_DIGITS);

  const formatted = getNumberFormatter(locale, {
    maximumFractionDigits: digits,
    notation: compact ? "compact" : "standard",
    ...(signed && { signDisplay: "exceptZero" }),
    ...(percent && { style: "percent" }),
    useGrouping: grouping,
  }).format(value);

  /* A typographic minus reads as a sign, not a hyphen; `parseLocalizedNumber` accepts it back. */
  return formatted.replace(/^-/u, MINUS_SIGN);
}

const SMALL_SIGNIFICANT_DIGITS = 3;

export function fractionDigitsFor(value: number): number {
  const size = Math.abs(value);

  if (size >= THOUSAND) {
    return 0;
  }

  if (size >= TEN) {
    return 1;
  }

  if (size >= 1) {
    return DEFAULT_FRACTION_DIGITS;
  }

  if (size === 0) {
    return DEFAULT_FRACTION_DIGITS + 1;
  }

  const leadingZeros = Math.max(0, -Math.floor(Math.log10(size)) - 1);
  return Math.min(MAX_FRACTION_DIGITS, leadingZeros + SMALL_SIGNIFICANT_DIGITS);
}

function digitsForResolution(resolution: number): number {
  return Math.max(0, Math.ceil(-Math.log10(resolution)));
}

/**
 * A wrong answer keeps a digit beyond its difference from the expected one, so rounding never makes
 * both read the same.
 */
export function exactFractionDigitsFor({
  expected,
  tolerance,
  value = expected,
}: {
  expected: number;
  tolerance: { kind: "absolute" | "relative"; value: number };
  value?: number;
}): number {
  const allowed =
    tolerance.kind === "absolute" ? tolerance.value : tolerance.value * Math.abs(expected);

  if (allowed === 0) {
    return MAX_FRACTION_DIGITS;
  }

  const difference = Math.abs(value - expected);
  const differenceDigits = difference > allowed ? digitsForResolution(difference) + 1 : 0;

  return Math.min(
    MAX_FRACTION_DIGITS,
    Math.max(
      DEFAULT_FRACTION_DIGITS,
      fractionDigitsFor(expected),
      fractionDigitsFor(value),
      digitsForResolution(allowed),
      differenceDigits,
    ),
  );
}

function decimalSeparator(locale: string): string {
  return (
    getNumberFormatter(locale, { minimumFractionDigits: 1 })
      .formatToParts(DECIMAL_SAMPLE)
      .find((part) => part.type === "decimal")?.value ?? "."
  );
}

const SPACES = /[\s\u00A0\u202F]/gu;
const GROUPING_SAMPLE = 12_345_678;
const PAIR_LENGTH = 2;

function groupingParts(locale: string): Intl.NumberFormatPart[] {
  return getNumberFormatter(locale, {}).formatToParts(GROUPING_SAMPLE);
}

/** The mark between digit groups: "," in English, a space in Polish, an apostrophe in Swiss German. */
export function groupingMark(locale: string): string {
  return groupingParts(locale).find((part) => part.type === "group")?.value ?? ",";
}

/** Indian English groups the digits above the thousands in pairs: 1,23,45,678. */
function groupsInPairs(locale: string): boolean {
  const groups = groupingParts(locale).filter((part) => part.type === "integer");
  return groups.slice(1, -1).some((part) => part.value.length === PAIR_LENGTH);
}

const GROUPED_DIGITS = /^[+-]?[1-9]\d{0,2}(?:[.,]\d{3})+$/u;
const PAIR_GROUPED_DIGITS = /^[+-]?[1-9]\d?(?:[.,]\d{2})*[.,]\d{3}$/u;

function groupsTheLocalesWay(text: string, locale: string): boolean {
  return GROUPED_DIGITS.test(text) || (groupsInPairs(locale) && PAIR_GROUPED_DIGITS.test(text));
}

/**
 * A lone separator is a decimal point unless it groups thousands the locale's way, like "1,000" in
 * English or "1.000" in Portuguese. "0,125" is always a decimal.
 */
function normalizeOneSeparator(text: string, separator: string, locale: string): string {
  const groupsThousands =
    decimalSeparator(locale) !== separator && groupsTheLocalesWay(text, locale);

  return groupsThousands ? text.replaceAll(separator, "") : text.replace(separator, ".");
}

/**
 * With both marks, the last is the decimal point in any language, since a learner may type their
 * region's notation: "1.234,5" and "1,234.5" both read 1234.5.
 */
function normalizeSeparators(text: string, locale: string): string {
  const [hasDot, hasComma] = [text.includes("."), text.includes(",")];

  if (hasDot && hasComma) {
    const [point, grouping] =
      text.lastIndexOf(".") > text.lastIndexOf(",") ? [".", ","] : [",", "."];

    return text.replaceAll(grouping, "").replaceAll(point, ".");
  }

  if (hasComma) {
    return normalizeOneSeparator(text, ",", locale);
  }

  return hasDot ? normalizeOneSeparator(text, ".", locale) : text;
}

/** `fractionDigits` counts the decimals as written: "1,50" has two. */
export function readLocalizedNumber({
  locale,
  text,
}: {
  locale: string;
  text: string;
}): { fractionDigits: number; value: number } | null {
  const cleaned = text.replaceAll(SPACES, "").replaceAll("\u2212", "-");

  if (!/^[+-]?[\d.,]+$/u.test(cleaned)) {
    return null;
  }

  const normalized = normalizeSeparators(cleaned, locale);

  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/u.test(normalized)) {
    return null;
  }

  const value = Number(normalized);
  const fractionDigits = normalized.split(".")[1]?.length ?? 0;

  return Number.isFinite(value) ? { fractionDigits, value } : null;
}

export function parseLocalizedNumber({
  locale,
  text,
}: {
  locale: string;
  text: string;
}): number | null {
  return readLocalizedNumber({ locale, text })?.value ?? null;
}

const GROUPED_NUMBERS =
  /(?<![\d.,])[1-9]\d{0,2}(?:(?<mark>[., \u00A0\u202F])\d{3})(?:\k<mark>\d{3})*(?:(?!\k<mark>)[.,]\d+)?(?![.,]?\d)/gu;

const GROUP_MARKS = /[^\d]/gu;

/**
 * Takes the thousands marks out of every number in a text: "de 200 a 1.600,5" reads "de 200 a
 * 1600,5". A lone comma or point before three digits is one only when it's `mark`, since "1,600" can
 * also be a decimal; a space, a second group or another decimal mark leaves no doubt.
 */
export function joinDigitGroups({ mark, text }: { mark: string; text: string }): string {
  return text.replaceAll(GROUPED_NUMBERS, (written) => {
    const marks = written.match(GROUP_MARKS) ?? [];
    const [group = ""] = marks;
    const isGrouped = group === mark || marks.length > 1 || !/[.,]/u.test(group);

    return isGrouped ? written.replaceAll(group, "") : written;
  });
}

const MAX_WRITTEN_FRACTION_DIGITS = 3;

/** The decimals a value was written with, up to three, so a value just past a range's limit never rounds onto it. */
export function writtenFractionDigits(value: number): number {
  const [, decimals = ""] = String(Math.abs(value)).split(".");
  return Number.isFinite(value) ? Math.min(decimals.length, MAX_WRITTEN_FRACTION_DIGITS) : 0;
}
