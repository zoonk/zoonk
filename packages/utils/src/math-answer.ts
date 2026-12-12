import { formatLocalizedNumber, getNumberFormatter } from "./localized-number";

const MATH_PRECISION = 12;
const KEEP_FOUR_DECIMALS_BELOW = 100_000_000;
const MAX_DECIMALS = 100;

const MINUS_SIGN = "−";
const MONEY_FRACTION_DIGITS = 2;
const WHOLE_MONEY_FROM = 1000;

const CURRENCY_SYMBOLS: ReadonlyMap<string, string> = new Map([
  ["$", "USD"],
  ["A$", "AUD"],
  ["C$", "CAD"],
  ["R$", "BRL"],
  ["US$", "USD"],
  ["£", "GBP"],
  ["¥", "JPY"],
  ["€", "EUR"],
  ["₹", "INR"],
]);

const ISO_CODE = /^[A-Z]{3}$/u;

const ATTACHED_UNITS: ReadonlySet<string> = new Set(["%", "°", "‰"]);

const NO_BREAK_SPACE = " ";

function currencyFor(unit?: string | null): string | null {
  if (!unit) {
    return null;
  }

  return CURRENCY_SYMBOLS.get(unit) ?? (ISO_CODE.test(unit) ? unit : null);
}

export function splitMoneyUnit(unit?: string | null): { currency: string; rest: string } | null {
  const whole = currencyFor(unit);

  if (whole || !unit) {
    return whole ? { currency: whole, rest: "" } : null;
  }

  const [head, ...rest] = unit.split(" ");
  const currency = currencyFor(head);

  return currency && rest.length > 0 ? { currency, rest: rest.join(" ") } : null;
}

function isWhole(value: number, digits: number): boolean {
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

  const formatted = getNumberFormatter(locale, {
    currency,
    maximumFractionDigits: Math.max(digits, minimum),
    minimumFractionDigits: minimum,
    notation: compact ? "compact" : "standard",
    ...(signed && { signDisplay: "exceptZero" }),
    style: "currency",
  }).format(value);

  return formatted.replace("-", MINUS_SIGN);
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
  const currency = currencyFor(unit);
  return currency ? currencyLayout({ currency, language }).position : "suffix";
}

/** Null for a sign that isn't money, or a language that writes money after the amount ("80 €"). */
export function moneySignGap({
  language,
  sign,
}: {
  language: string;
  sign: string;
}): string | null {
  const currency = currencyFor(sign);

  if (!currency) {
    return null;
  }

  const layout = currencyLayout({ currency, language });
  return layout.position === "prefix" ? layout.gap : null;
}

function currencyLayout({
  currency,
  language,
}: {
  currency: string;
  language: string;
}): { gap: string; position: "prefix" } | { position: "suffix" } {
  const parts = getNumberFormatter(language, { currency, style: "currency" }).formatToParts(1);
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

/** Keep the precision of drawn values, dropping arithmetic noise such as 0.30000000000000004. */
function mathValue(value: number): number {
  return Number.isInteger(value) || Math.abs(value) >= KEEP_FOUR_DECIMALS_BELOW
    ? value
    : Number(value.toPrecision(MATH_PRECISION));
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
      maximumFractionDigits: maximumFractionDigits ?? MAX_DECIMALS,
      minimumFractionDigits: maximumFractionDigits === undefined ? cents : undefined,
      value: amount,
    });

    return money.rest ? `${formatted} ${money.rest}` : formatted;
  }

  const number = getNumberFormatter(language, {
    maximumFractionDigits: maximumFractionDigits ?? MAX_DECIMALS,
  }).format(amount);

  return withUnit(number, unit);
}
