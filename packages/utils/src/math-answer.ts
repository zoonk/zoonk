import { MAX_FRACTION_DIGITS, formatLocalizedNumber, getNumberFormatter } from "./localized-number";
import { CURRENCY_MARKS } from "./money-marks";
import { countDecimalPlaces, isRoundedAnswer } from "./rounded-answer";

const EXACT_DECIMALS = 6;
const DRAW_PRECISION = 12;
const ROUND_TRIP_DIGITS = 17;

const MINUS_SIGN = "−";
const MONEY_FRACTION_DIGITS = 2;
const WHOLE_MONEY_FROM = 1000;

const ISO_CODE = /^[A-Z]{3}$/u;

const ATTACHED_UNITS: ReadonlySet<string> = new Set(["%", "°", "‰"]);

const NO_BREAK_SPACE = " ";

function isCurrency(unit: string): boolean {
  return CURRENCY_MARKS.has(unit) || ISO_CODE.test(unit);
}

/** `currency` is the sign or code as the unit writes it, which `formatMoney` keeps. */
export function splitMoneyUnit(unit?: string | null): { currency: string; rest: string } | null {
  if (!unit) {
    return null;
  }

  const [currency = "", ...rest] = unit.split(" ");
  return isCurrency(currency) ? { currency, rest: rest.join(" ") } : null;
}

/** A sign stays as written: by its code alone, "$" would read "USD" in Spanish and "₺" "TRY" in English. */
function formatCurrencyParts({
  currency,
  locale,
  value,
  ...options
}: Intl.NumberFormatOptions & {
  currency: string;
  locale: string;
  value: number;
}): Intl.NumberFormatPart[] {
  const code = CURRENCY_MARKS.get(currency);

  const parts = getNumberFormatter(locale, {
    ...options,
    currency: code ?? currency,
    ...(code && { currencyDisplay: "narrowSymbol" }),
    style: "currency",
  }).formatToParts(value);

  return code
    ? parts.map((part) => (part.type === "currency" ? { ...part, value: currency } : part))
    : parts;
}

function isWhole(value: number, digits: number): boolean {
  if (Number.isInteger(value)) {
    return true;
  }

  const scale = 10 ** digits;
  return Math.round(value * scale) % scale === 0;
}

/** Cents show only when there are some and the amount is small ($3.50, $200, $103,449). */
export function moneyFractionDigits(value: number): number {
  return Math.abs(value) >= WHOLE_MONEY_FROM || isWhole(value, MONEY_FRACTION_DIGITS)
    ? 0
    : MONEY_FRACTION_DIGITS;
}

export function formatMoney({
  compact = false,
  currency,
  locale,
  maximumFractionDigits,
  minimumFractionDigits,
  signed = false,
  value,
}: {
  compact?: boolean;
  /** An ISO code, or a sign from `CURRENCY_MARKS`. */
  currency: string;
  locale: string;
  maximumFractionDigits?: number;
  minimumFractionDigits?: number;
  signed?: boolean;
  value: number;
}): string {
  const digits = maximumFractionDigits ?? moneyFractionDigits(value);

  const minimum =
    minimumFractionDigits ?? (isWhole(value, digits) ? 0 : Math.min(digits, MONEY_FRACTION_DIGITS));

  const parts = formatCurrencyParts({
    currency,
    locale,
    maximumFractionDigits: Math.max(digits, minimum),
    minimumFractionDigits: minimum,
    notation: compact ? "compact" : "standard",
    ...(signed && { signDisplay: "exceptZero" }),
    value,
  });

  return parts
    .map((part) => part.value)
    .join("")
    .replace("-", MINUS_SIGN);
}

/** A sign written against the digits, with no space: "45%", "90°". */
export function isAttachedUnit(unit?: string | null): boolean {
  return Boolean(unit && ATTACHED_UNITS.has(unit));
}

export function withUnit(formatted: string, unit?: string | null): string {
  if (!unit) {
    return formatted;
  }

  return isAttachedUnit(unit) ? `${formatted}${unit}` : `${formatted}${NO_BREAK_SPACE}${unit}`;
}

/** Money in its currency's format ("R$12.50 per hour"), any other unit after the number ("45%"). */
export function formatWithUnit({
  compact,
  grouping,
  locale,
  maximumFractionDigits,
  unit,
  value,
}: {
  compact?: boolean;
  grouping?: boolean;
  locale: string;
  maximumFractionDigits?: number;
  unit?: string | null;
  value: number;
}): string {
  const money = splitMoneyUnit(unit);

  if (money) {
    const amount = formatMoney({
      compact,
      currency: money.currency,
      locale,
      maximumFractionDigits,
      value,
    });

    return money.rest ? `${amount} ${money.rest}` : amount;
  }

  return withUnit(
    formatLocalizedNumber({ compact, grouping, locale, maximumFractionDigits, value }),
    unit,
  );
}

export function getUnitPosition({
  language,
  unit,
}: {
  language: string;
  unit: string;
}): "prefix" | "suffix" {
  return isCurrency(unit) ? currencyLayout({ currency: unit, language }).position : "suffix";
}

/** Null for a sign that isn't money, or a language that writes money after the amount ("80 €"). */
export function moneySignGap({
  language,
  sign,
}: {
  language: string;
  sign: string;
}): string | null {
  if (!isCurrency(sign)) {
    return null;
  }

  const layout = currencyLayout({ currency: sign, language });
  return layout.position === "prefix" ? layout.gap : null;
}

function currencyLayout({
  currency,
  language,
}: {
  currency: string;
  language: string;
}): { gap: string; position: "prefix" } | { position: "suffix" } {
  const parts = formatCurrencyParts({ currency, locale: language, value: 1 });
  const symbol = parts.findIndex((part) => part.type === "currency");
  const number = parts.findIndex((part) => part.type === "integer");

  if (symbol > number) {
    return { position: "suffix" };
  }

  const gap = parts
    .slice(symbol + 1, number)
    .map((part) => part.value)
    .join("");

  return { gap, position: "prefix" };
}

/** Preserve short exact amounts. A longer calculation can show a rounded answer the learner can enter. */
function mathValue(value: number): number {
  if (Number.isInteger(value)) {
    return value;
  }

  const leadingZeros = Math.max(0, -Math.floor(Math.log10(Math.abs(value))) - 1);

  if (countDecimalPlaces(value) <= leadingZeros + EXACT_DECIMALS) {
    return value;
  }

  const places = Math.min(MAX_FRACTION_DIGITS, leadingZeros + MONEY_FRACTION_DIGITS);

  const rounded = Number(value.toFixed(places));

  return isRoundedAnswer({ expected: value, value: rounded })
    ? rounded
    : Number(value.toPrecision(DRAW_PRECISION));
}

export function formatMathAnswer({
  language,
  maximumFractionDigits,
  unit,
  value,
}: {
  language: string;
  maximumFractionDigits?: number;
  unit: string | null;
  value: number;
}): string {
  const amount = maximumFractionDigits === undefined ? mathValue(value) : value;
  const money = splitMoneyUnit(unit);

  if (money) {
    const cents = Number.isInteger(amount) ? 0 : MONEY_FRACTION_DIGITS;

    const formatted = formatMoney({
      currency: money.currency,
      locale: language,
      maximumFractionDigits: maximumFractionDigits ?? MAX_FRACTION_DIGITS,
      minimumFractionDigits: maximumFractionDigits === undefined ? cents : undefined,
      value: amount,
    });

    return money.rest ? `${formatted} ${money.rest}` : formatted;
  }

  const number = getNumberFormatter(
    language,
    maximumFractionDigits === undefined || maximumFractionDigits === MAX_FRACTION_DIGITS
      ? { maximumSignificantDigits: ROUND_TRIP_DIGITS }
      : { maximumFractionDigits },
  ).format(amount);

  return withUnit(number, unit);
}
